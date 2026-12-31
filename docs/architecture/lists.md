# Add-as-you-go lists, spending tiers, children and loans

Read before touching a DYN list (loans, income streams, one-time income, extra and lump expenses, spending tiers, children), `normalizeLists`, or the loan schedules.

Related: [self-employment.md](self-employment.md), [inherited-accounts.md](inherited-accounts.md), [us-federal-tax.md](us-federal-tax.md), [inputs-and-ui.md](inputs-and-ui.md), [us-health.md](us-health.md), [canada-benefits.md](canada-benefits.md), [us-accounts.md](us-accounts.md), [magi-iteration.md](magi-iteration.md).

## The lists

## Add-as-you-go lists (loans, extra income, extra expenses, one-time items)

`state.loans`, `incomeSources`, `oneTimeIncome`, `extraExpenses`,
`lumpExpenses` (and `children`, below) are arrays that **default to `[]`** (cap `LIST_MAX = 10`);
the old fixed slots and the `otherLoansEnabled`/`otherIncomeEnabled` master
flags are gone. All five render from one generic DYN block (specs per list,
`renderDynList(name)`, delegated input/change/click handlers) — add a field
by editing the spec, not by hand-writing HTML. Ids are `<prefix><index><Field>`
(e.g. `extraExp0Amount`, `lumpExp0RepeatEvery`). Growth model: items have
`followGrowth` (true = income growth for income, inflation for expenses) or
their own `growth` %; `itemGrowthFactor()` applies it from today, and the
historical engine substitutes its actual-inflation `factor`. Age windows use
Partner A's age. `lumpExpenseHits(e, age)` handles repeat-every/until.
Lump expenses are subtracted out of guardrail needs, `firstWithdrawal`, and
`bondTarget` sizing. `normalizeLists()` (called from `normalizeState`)
migrates legacy saves: flag present+off → list dropped; flag on → only
configured loans / `enabled` streams kept, legacy income streams pinned to
`followGrowth:false, growth=inflation` so old projections reproduce exactly.
`flat: true` on `oneTimeIncome`/`lumpExpenses` makes `itemGrowthFactor` return
1 (and one-time income skip `factor`) — the amount is exact dollars at that
age; the growth fields hide via `showIf`. The old Bridge / part-time income
section (`bridge*` fields) is removed; `normalizeLists()` converts a saved
`bridgeEnabled` plan into income streams (start clamped to that partner's
retirement age, Partner B's window shifted into Partner A's age) and deletes
every `bridge*` key — note `normalizeState` spreads unknown keys, so any
retired field must be deleted explicitly or it re-migrates on every load.

**Row names.** Every row of the six lists (not children) carries an optional `name`: a string, trimmed, at most
`LIST_NAME_MAX = 40` characters, `''` when blank (`normalizeLists` keeps it; a missing or non-string value becomes `''`; the bridge
migration writes `''`; the US stream and lump normalizers spread `...x`, so they carry it). The first field of each spec is
`{ key: 'name', kind: 'text', label, placeholder }`; `dynFieldHtml` renders a `text` kind as a `maxlength=40` text box, and
`listRowLabel(spec, item, i)` (`dyn-fields.js`) builds the row header (`Loan 2 · Car`). `list-titles.js` holds the pure
`LIST_ROW_TITLES` (both `dyn.js` files use it for `rowTitle`) and `itemLabel(listKey, item, i)` (the name, else the title), which
the cash-flow diagram uses to label bands. The text is shown only through `textContent` or `escapeHtml`. A name changes no number, so
`monteCarloSeed` and the US stored-plan `fingerprintJson` hash `withoutListNames(...)` (`lists.js`): old saves and named saves hash
alike. Editing: the name box is the one list field whose `input` writes state, header and autosave with no render (the others call
`scheduleRender()`), and whose `change` writes the trimmed value and renders only while `#sankeyCard` is open.

## Income streams, owner and kind

**Income streams, owner and kind (US, E1b).** A stream row also carries `owner` ('A'/'B'), `kind` ('other' = Not earned /
`'wages'` = W-2) and a contribution panel (`contribute`, `deferralType`, `deferralPct`, `matchPct`, `afterTaxPct`, `personalPct`),
normalized by the US-only `normalizeUsStreams(s, raw)` (`src/us/core/inputs/list-rules.js`; the shared `normalizeLists`
keeps only the common keys, so these are read from `raw`, aligned to the filtered list; anything but a literal `'B'` / `'wages'` /
`true` / `'roth'` is the legacy meaning). Canada's streams: "The Canada lists" below. The shared list renderer
(now `src/shared/core/inputs/dyn-fields.js`) has a `kind: 'select'` field (`options: [[value, label], ...]`). `streamAmountsForYear(streams, yearCtx, out)`
(pure, scratch `STREAM_OUT`, just above `listAmountsForYear`) splits the year's streams: owner A in single-person mode, the window
tested on the owner's age, W-2 skipped once the owner is dead, not-earned moved to the survivor's bucket; `total` is the old
`extraIncome` sum bit for bit and stays the cash figure. `buildTaxProfile` takes `streamWagesA/B` (added to the owner's wages, less
the traditional contributions in `streamWageCutA/B`) and `streamOtherA/B` (not earned); the profile carries `extraA` / `extraB`
(replacing `extraIncome`), and `taxFor` puts each on its owner's return (the two-filer branch gives B's return `extraB`).
`payrollTax` takes `streamWagesA/B` so the Social Security base and the Additional Medicare threshold are shared with the salary.
`streamPlanContributions` (just above `retirementContributions`) fills contributing W-2 streams after the salary, against
per-person deferral / catch-up / IRA rooms (what the salary left) and per-stream annual-additions room; see the spec
(`docs/superpowers/specs/2026-10-08-e1b-income-streams-design.md`) section 5.4. Every added term is an exact 0 for a legacy save, so
existing snapshots did not move. Tests: `tests/income_streams.js`, `tests/stream_contributions.js`, `test_income_streams.js`.

## Row months (Months PR 2, US V224 / Canada V106)

The row ages are whole (fractional-age series PR 1, V248 / V116: a start rounds up, an end down, a one-time age to the
nearest; `inputs-and-ui.md`, "Whole ages"): a part-year is the row's months. Two exceptions to "a saved plan's range rows do not
move", both only for an old save with fractional row ages: two spending tiers whose starts round to the same age (60.5 then 61)
now tie, and the first listed wins (the later start won before); and a US wages or self stream with a fractional end age now
records its IRMAA work-stoppage appeal (`E = endAge + 1 - age` was fractional, a no-op on the Int8Array).

An income stream (both planners) and a US income change may carry `startMonth` (an integer 2..12) and `endMonth` (1..11): the calendar
month of the plan year in which the row's owner is the start age (Canada streams' months follow Partner A's age), and the last month of the year they are the end age. They are set-only
like `planStartMonth`: the normalizers (`normalizeLists`, `normalizeIncomeChanges`) keep a valid integer (an integer-valued numeric
string becomes the number) and drop anything else, so January as a start and December as an end are the absent key, which is the whole
year. The helpers are in `src/shared/core/income/year-share.js`: `rowStartMonth`, `rowEndMonth`, `rowHasMonths` (validity, not presence),
`rowMonthShare(row, age, from)` (the months of the year at `age` the row is active, from month `from`, over 12), `rowMonthsBefore`, and
`rowActiveAt(row, age)`, the window test every yearly reader uses: today's `startAge <= age <= endAge`, and also at least one active month
when the row has months (a same-year row whose end month is before its start month is never active; the row shows the warning note
"Ends before it starts: no effect."). Stream ages are not rounded, so the start year is `ceil(startAge)` and the end year `floor(endAge)`.
The row's selects are `dynRowMonthField('start' | 'end', short)` and the note `DYN_ROW_MONTHS_NOTE` (`dyn-fields.js`); an income change's
months move **pay only**: the job flag, the employer health plan and Medicare's age + 2 test follow the year's whole-year pick
(`activeIncomeChange`), and the IRMAA appeal reads `basePayWhole`. Row months are part of `monteCarloSeed` like a row's ages; absent keys
leave every seed unchanged. How the engine reads them: [engine.md](engine.md), "Plan start month".

## One-time income

**One-time income (US, E1d; spec `docs/superpowers/specs/2026-10-09-e1d-one-time-income-design.md`).** A `oneTimeIncome` row also
carries `kind` (`'free'` default = tax-free, `'wages'` = severance or bonus with payroll tax, `'ordinary'` = no payroll tax, `'gain'` =
long-term gain), `owner` ('A'/'B'), `gainPct` (the taxable share of a gain, 0-100, default 100) and `activeBusiness` (the gain leaves
net investment income but stays in MAGI), normalized by the US-only `normalizeUsLumps(s, raw)` (read from the raw save and aligned like
`normalizeUsStreams`; anything unknown is the legacy meaning, tax-free for Partner A). `lumpAmountsForYear(lumps, yearCtx, out)` (pure, scratch
`LUMP_OUT`, just below `streamAmountsForYear`) reads the rows defensively (a raw row loaded through `Object.assign` with no `kind` is tax-free,
any owner but `'B'` is A, a non-number `gainPct` reads as 100 and a boolean `true` reads as 1; hand-edited saves only), puts owner A in single-person mode, treats the owner as dead from the death year
on (a dead owner's wages or ordinary lump goes to the survivor as ordinary income with no payroll tax; a dead owner's gain is tax-free), sends a
gain's basis to `taxFree`, and sums the taxable part in `flowTotal`, the one gate (a lump year is `flowTotal > 0`). `oneTimeAmount` =
`taxFree` (today's cash path, `bal.cash += oneTimeAmount`, bit for bit); taxable lumps join the year's `wages` (so they pay their own tax
inside the flow). Wages lumps reach the owner's return and payroll through `streamWagesA/B` (also the self-employment Social Security wage
base, `ssWagesA/B`), ordinary lumps through `streamOtherA/B`; neither makes a retirement contribution. Gains ride the profile: `lumpOn`,
`lumpGainA/B`, `lumpGainNoNiitA/B` (both `buildTaxProfile` literals always carry them, the survivor remap moves B's into slot A; read only
under `lumpOn`): `taxFor` adds them inside each branch (joint and one-person: to `gains`; two filers: to each return's own `gainA/B`; the NIIT
leaves out the no-NIIT part from net investment income only), `returnMagis` appends each owner's gain, and `magiBase0` and `row.income`
include them. Guardrails: a lump year records no guardrail withdrawal and no `firstWithdrawal`, and clears `prevPortfolio` after its own step,
so the next year holds the multiplier. The trace carries `guardrails`, `firstWithdrawal` and `forcedPass`. Tests: `tests/lump_income.js`,
`test_lump_income.js`.

## Spending tiers

`state.spendingTiers` is a sixth DYN list (ids `tier<i>…`): amount, startAge,
endAge, followGrowth/growth. `baseSpendingNominal(age, year, factor, incomeFactor)`
is the single place both engines (and `projectedExpense`) read household
spending (`projectedExpense` also adds each year's `loanSchedules().payments`, the Loans list's scheduled payments, as its last term) — the active tier that started latest wins (ties: first in list),
else `state.spending * factor`. Legacy five-slot saves (`enabled`/`age`) are
migrated in `normalizeLists()` as open-ended (end 120) inflation-following
changes, which reproduces the old projections exactly. Additional expenses
(`#extraExpensesGroup`) is `data-cat="spending"`; one-time expenses and other loans are
also `spending`; the pre-retirement healthcare group is `benefits`; additional income is `income`; survivor planning is `survivor`.

## The Canada lists (parity roadmap PR 1, V151)

Canada's streams, one-time income, income changes and other assets run through the US list code: `listAmountsForYear`
(`src/shared/core/income/streams-and-lumps.js`), `src/shared/core/income/income-changes.js` and `other-assets.js`, with the row specs and the
normalizers of the last two shared. What differs:

- **Streams** carry `owner` (`'A'` / `'B'`, on that partner's age) and `kind` `'other'` (the default, today's meaning) or `'wages'`: pay with CPP / QPP
  and EI, which stops at the owner's death. `self` (V152) is net self-employment income: both halves of the CPP or QPP, no EI, and it opens RRSP room ([canada-tax.md](canada-tax.md)). `normalizeCaStreams`, `src/canada/core/inputs/list-rules.js`.
- **One-time income** carries `kind` `'free'` (the default), `'wages'`, `'ordinary'` or `'gain'`, with `owner` and `gainPct` (`normalizeCaLumps`). Half of
  a gain is income on its owner's return. The taxable kinds join the year's flow and `row.wages`, as in the US, with `row.lumpTaxable` and `row.lumpGain`;
  such a year records no guardrail or first withdrawal.
- **`rollover: true`** (Canada's only extra argument): when an asset's or a gain's owner has died, their share stays taxable on the survivor's
  return, because property passes to a spouse at its cost. There is no step-up (`assetYearTop`'s two flags are false).
- **EI benefits** use the Unemployed row (at most 45 weeks; default: 55% of weekly pay, at most $729 a week in 2026; canada.ca, read 2026-12-26). They are other income, with
  no payroll items. An unemployed partner's workplace health plan ends, so the private insurance cost applies unless the other partner works.
- **Assets at the last death:** `estate.otherAssets` and `estate.assetGains` (`heldAssetGains`) enter the deemed disposition and the probate base.
- **Seeds:** `withoutInertListKeys` drops a Canada row's default owner, kind and gain share, so a plan saved before them keeps its Monte Carlo seed.

`tests/unit/canada/life-events.test.js` covers these.

## Medical cost changes (US)

`state.medicalChanges` (US) is a DYN list (ids `medChange<i>…`; container `#medicalChangeFields` in the group "Medical costs and HSA"). A row
is `{ name, amount, startAge, endAge }`: a yearly figure in today's dollars that replaces `medicalCare` at those of Partner A's ages; the
one that started latest wins (`medicalCareAt`, `src/shared/core/income/medical-care.js`). `normalizeMedicalChanges` guards it on load.

## Moves to another state (US)

`state.stateMoves` (US) is a DYN list (ids `stateMove<i>…`; container `#stateMoveFields` under the state selector). A row is `{ state, age }`; `state: ''`
(a new row, or a code the table doesn't know) is no move yet. An emptied age box reads as next year (`blankTo`), never 0. What reads it:
[us-state-tax.md](us-state-tax.md), "Moves to another state".

## Home moves

`state.homeMoves` is a DYN list (ids `homeMove<i>…`; container `#homeMoveFields` in `#homeMoveGroup`, Housing, hidden while renting). The spec and the
three notes (`moveProblem`, `moveResult`, `moveWarning`) are in `src/shared/core/inputs/home-move-fields.js`; the row's shape is in
`home-move-rows.js`. An amount not entered is `null` (`blankTo: null` on a money box), and 0 is an answer for a rent or a yearly cost. The result note
reads the run on the page (`row.homeMove`), handed over by `renderHomeMoves(rows)` (`src/shared/ui/inputs/home-move-notes.js`) at each render, so it can
trail a typed figure by the render's pause. The tip, the two cost hints and the usual loan term (US 30, Canada 25) are each `dyn.js`'s. `homePaid` (US only; `FIELDS`, `blankNull: true`) is what today's home cost: `null` when empty, never 0. What the run does:
[engine.md](engine.md), "Home moves".

## Income changes

`state.incomeChanges` is a DYN list (ids `incChg<i>…`; container `#incomeChangeFields`, `DYN.incomeChanges` in `src/us/core/inputs/dyn.js`;
both planners since Canada V151: the row spec is `incomeChangesSpec`, `src/shared/core/inputs/asset-rows.js`, with each country's words and weekly benefit; "The Canada lists" below). A row is `{ name, owner, unemployed, amount, benefitWeekly, weeks,
startAge, endAge }`; `normalizeIncomeChanges` (`src/shared/core/inputs/life-event-lists.js`, cap `LIST_MAX`) keeps `owner` `'A'` or `'B'`, `unemployed`
only when literally `true`, `amount` and `benefitWeekly` at 0 or more, `weeks` a whole number 0-52 (default 26), `startAge` a whole age 0-120
(whole, because the benefit is paid at `age === startAge`) and a blank `endAge` as 120 (open-ended). `amount` is kept while Unemployed is
ticked (unticking restores it) and the engine ignores it then. The row's fields are the `name`, the owner (hidden for a single person), the
Unemployed box (which hides the pay box and shows the benefit boxes), the new yearly pay, the weekly benefit (`benefitWeekly`, defaulting when
the row is added to about half of Partner A's weekly pay, capped at $600, 0 when self-employed), the weeks, and the start and end ages,
the partner's own age (a new row starts at Partner A's age + 1). Both defaults come from `incomeChangeDefaults(p)` in the US `dyn.js`; a
switch of owner (the owner field's `onSet`, below) moves the start age and the benefit to the new owner's defaults, each only while it still
holds the previous owner's default, so a typed value stays. `endAge` is an `int` number field with `blankTo: 120` (open-ended) and `startAge`
one with a `blankTo` function giving the owner's age + 1 (Partner A's for a single person), so a cleared start box never makes the change apply from age 0; on `change` the box shows that value. A note appears when the start is at or past the owner's retirement age (no effect).

`src/shared/core/income/income-changes.js` holds the helpers. `activeIncomeChange(inputs, p, age)` is the owner's row active at that partner's age
(start through end, inclusive) that started **latest** (the spending tiers' rule; a tie of start ages goes to the later start month, then the
first row), `null` when none or when the list is missing (a hand-built test profile); `activeIncomeChangeInMonth(inputs, p, age, k)` is the same
for one month of the year. `basePayWhole(inputs, p, age)` is the yearly pick: 0 for an Unemployed row, the row's `amount` otherwise, else
`incomeA` / `incomeB`. `basePayAt` is month-weighted (`basePayMonths(inputs, p, age, 1)`) in an `incomeChangeBoundary` year (a month-dated row
starts after January or ends before December), else `basePayWhole`; `basePayTimed` is the withdrawal-timing form. Months: "Row months" above.
`unemploymentBenefitAt(inputs, p, age, m)` pays an Unemployed row from its start month at 52/12 weeks a month, `benefitWeekly * W` with
`W = min(52, weeks)` (a row with months: also at most 52/12 weeks for each month from its start month through its end month, so the weeks
stop at the row's end month); weeks past December spill into the next year, weeks before the plan start month `m` (a stub year 0)
are dropped, and a row that started before last year pays none.
**First-year rule:** the benefit is paid only in the year the partner's age equals the row's `startAge` (and the next year, for the spill), so a row that
started before last year pays no benefit. The engine multiplies it by the year's price level and pays it only while the partner is
working (under the death-clamped retirement age), as not-earned income on that partner's slot (`streamOtherA/B`), also in `row.wages`;
the row carries `unemploymentBenefit` / `unemploymentBenefitA` / `unemploymentBenefitB` only in a year that pays one. Base pay is read
through these helpers ([engine.md](engine.md)); the field, the summary, the report, the wizard and the guidance read `incomeA` / `incomeB` directly.
Health coverage and the tax treatment: [us-health.md](us-health.md). The key is in `monteCarloSeed` and the plan optimizer's `fingerprintJson`
(a list that is empty adds nothing to either), and `tests/unit/us/income-changes.test.js` covers the helpers and the engine.
A single person's Partner B row counts as Partner A's (`activeIncomeChange` reads `(inputs.singlePerson ? 'A' : r.owner)`, the rule income streams and lumps follow); survivor periods keep `singlePerson` false, so the survivor remap is unaffected.
Test: `node test_dynamic_lists.js`.

## Other assets

`state.otherAssets` (`defaults`: `[]`; both planners since Canada V151, "The Canada lists" below) is a list of things owned or
bought that the plan holds as net worth, not as investable money. PR 7 built the engine; PR 8 (V218) added the sidebar list (see "The list (PR 8)" below). A row is `{ name, type, owned, buyAge, price, paid, growth, depreciation, carry, sell,
loan, owner, priceBasis }`; `normalizeOtherAssets(s, raw)` (`src/shared/core/inputs/life-event-lists.js`, cap `LIST_MAX`, called after
`normalizeIncomeChanges`, read from the raw save) keeps `type` `'property'` or `'vehicle'` (else property), `owned` only when literally
`true`, `buyAge` a whole age 0-120 (default 60), `price`, `paid` and `carry` at 0 or more, `growth` -20 to 20 (default 0.5 property, 0 vehicle),
`depreciation` 0 to 50 (default 0 property, 15 vehicle), `sell` `'keep'` or a whole age 0-120 (a bought row's sale at or below its `buyAge`
becomes `buyAge + 1`), `owner` `'A'`, `'B'` or `'joint'` (default), `priceBasis` `'market'` or `'budget'` (default market) and `loan` a whole
index of an existing fixed-term (not revolving) loan row that no earlier asset already names, else -1. The normalizer reads no age but the
row's own, because Partner A's age can change after a load: the engine clamps against today's age. The key is in `NAMED_LISTS`, in
`monteCarloSeed` and the plan optimizer's `fingerprintJson` only when it holds a row, and `withoutInertListKeys` drops the `startAge` of a
loan an asset names (the asset sets its start) and drops an inert `buyMonth` / `sellMonth` (below; a kept row's `sellMonth`, an owned row's `buyMonth`), re-emitting the kept ones last (`buyMonth`, then `sellMonth`), so every save without assets or months hashes as before.

**The list (PR 8, V218).** `DYN.otherAssets` (US `dyn.js`; group `#otherAssetsGroup`, `data-cat="assets"`, placed after Housing; container
`#otherAssetsFields`, ids `asset<i>...`) draws one row per asset, opt-in options `clampTyped: true`, `linked: ['loans']` and `rowStatus`
(see [inputs-and-ui.md](inputs-and-ui.md)). A new row (`fresh`) is the normalizer's defaults with the buy age next year. Fields: name; type
(a switch moves `growth` and `depreciation` to the new type's defaults only while each still holds the old type's, and redraws the list only
then; the owner is kept); "I own it now" (redraws the list, so the price label reads "Value today" or "Price"); buy age (not owned; an empty box reads
as next year); buy month (not owned); price; "What you paid" (owned property only); "Price when I buy" (`priceBasis`, a bought row with growth not 0); growth, depreciation,
yearly carrying cost; sell age; sell month (a sale age set); owner (a couple's property only); "Paid with"; a note. **Keep is a blank sell box**: it stores `'keep'` (`blankTo:
'keep'`) and a `'keep'` row's box shows empty (placeholder "Keep"). The row header ends with `assetRowStatus(item)`: `Kept`, or `Sold at N`
with N the sale age the run uses (the notes and the loan row's note name the months, "in April, at age 61" / "this April" and "sold in July"; the print report reads "bought in April at 61" / "bought this April"; `Sold at N (July)` with a sell month) (`assetSaleYear`'s max, so a sale age at or before the buy age shows the year after; a sale past
`planLastAge` is a keep, as the engine treats it). A typed number is clamped to the field's min / max as it is stored (`clampTyped`): a
growth of 30 holds 20 at once, and the box is rewritten to the held value on its `change`.

**The loan link.** "Paid with" is a `numeric` select (the stored `loan` is a number; the engine compares with `===`) whose options are the
function `assetLoanOptions(item, i)`: "Cash from savings" (-1), then each fixed-term loan row no other asset names; the row's own link is
always listed. The loans list is `linked`: an add or remove of a loan row redraws the assets list, any other edit of a loan (its name too)
refreshes it in place (`dynApplyVisibility` rebuilds the option lists, leaving a focused select alone). Removing a loan row calls
`onRemove(i, s)` -> `remapAssetLoans(assets, removed)` (a link to it becomes -1, a higher one moves down by one), and retyping a loan row to
revolving calls `unlinkAssetLoan(assets, j)` (a card or a line of credit cannot be named; retyping it back does not restore the link); both run inside the row's `applyEdit`, so one Undo restores the retype and the link together.
The button `loanAction` (kind `action`, `ASSET_LOAN_ACTION`) adds a fixed-term loan for the asset, linked, in one undo step, or goes to the one it has.
`buyCostPct` and `sellCostPct` (property only, stored only above 0, a new row's 3 and 7) raise the purchase and its basis, and come off the sale before the
loan and the gain; `row.assetCosts` has the year's.
The asset's note (`assetNote`) says what the loan does (bought: starts when bought and borrows its original principal; owned: its
balance is paid from the sale; kept: runs its term), warns "Sold the year after it is bought (age N)." for a sale at or before the buy
age ("Sold next year (age N)." for an owned row, and no warning when the sale is past the plan's end), or points to Other loans when
there is a price and no loan to pick. The loan row follows the asset: `loanStartsLater` reads `loanStartYearOf` (so a named loan's start
is the asset's), the loan's start box and started note hide while an asset names it (`namedByAsset`), `assetLoanNote` says "Pays for
..." / "Tied to ..., owned now", and **the Remaining balance box follows the engine's read**: it is hidden for a loan named by an asset bought in a
future year (`loanStartsLater`: the engine never reads it, even at principal 0), and for one bought this year while its principal and term are
both above 0 (it borrows, so the balance is not read). It is shown only for a buy this year with principal or term 0 (for a loan of a bought asset; it borrows nothing,
and a death in year 0 then reads the balance), beside a warning
(`Enter the amount to borrow and the term: ...`); an owned asset's loan with balance 0 warns "Enter its remaining balance: the loan runs
from it." A row with a balance but no term warns that no payment is counted (without a principal the payment comes from the balance); a term outside 1 to 50 years is refused with a note
(`limit: LOAN_TERM_LIMIT` in the spec, see "Limits of the number boxes" in [inputs-and-ui.md](inputs-and-ui.md)).

**Results.** The projection table has an "Other assets" column (`th[data-col="otherAssets"]`, no id, hidden unless a row has the key; set on
every render) after Home equity. The CSV adds six columns only with an asset (so the 66-column export is unchanged otherwise): "Other
assets" after "Home equity", then after "One-time expenses" the five flows: "Asset purchases (in one-time expenses)", "Asset carrying costs
(in other recurring expenses)", "Asset sales (gross; the untaxed part, less a loan paid off, in one-time income, the gain in wages)",
"Asset sale gains (in wages)" and "Loan paid off from a sale" (named as parts of existing columns, so a sum never counts twice). The print
report adds an "Other assets" column to the year table and one key-assumption line per asset (`Other asset: <label>`: kind, "owned, worth $X today" or
"bought this year" / "bought at N" with the price in today's dollars, status, the loan). The chart subtitle and the "Net worth at retirement"
caption (`#retireNWSub`) add "other assets" when there is a row. The Sankey and cash-flow items read `<label>: sale`, `: carrying cost`,
`: purchase` and `: loan payoff` (`assetItem` in `sankey-columns.js`; `sub` is the row title only for a named row). The group summary reads
`N asset(s) · $X today` (the prices).

**Months (fractional-age series PR 3, US V252).** A row may carry `buyMonth` (a bought row only) and `sellMonth` (only with a sale age), each a
whole month 2..12 (blank is January: the year's start, the whole-year behavior of before; a stored month is never 1). `normalizeOtherAssets`
keeps a month only on a row it applies to (an owned row's `buyMonth` and a kept row's `sellMonth` are dropped, so a change of mind is not
stored); the UI selects "Buy month" (after the buy age; hidden for an owned row) and "Sell month" (after the sell age; hidden while kept)
are `dynMonthField` (`dyn-fields.js`, the one `MONTH_NAMES` list, January the blank option). The pure helpers `assetBuyMonth(a)` /
`assetSellMonth(a)` (`other-assets.js`) give 1..12 (1 for no month). **Carry:** `assetCarry(a, ageA, year, factor, from = 1)` scales the buy
year by `(13 - b) / (13 - from)` (the months from the buy month over the period's months from `from`, the plan start month in a stub year 0;
the whole period when `b <= from`) and the sale year by `(s - 1) / 12`; `yearCarryFull` is a stub year 0's whole-year carry (read into
`extraExpenseFull`, the reserve sizing). **The linked loan** (`loanSchedule`, below, "Loan schedules") starts at the buy month
(in year 0 of a stub, the later of the buy month and the plan start month; `fullYear0` counts from the raw buy month), pays only the months
before the sell month in the sale year (`payments[endYear]`; `loanYearPayment` pays it after the survivor check, so a death before the sale
year still pays nothing), and its payoff is the balance at the sale (`lastPay` is nulled only when the sale stopped the loop with a payment
due). The plan-time expense (`projectedExpense`) counts those pre-sale payments, consistent with the carry. **Kept yearly:** the price, the
sale's value and its tax stay the year's (no month in the value curve), the loan's cash arrives whole in the buy year; and a stub year 0
clamps a buy month before the plan start month to the plan start month for the carry and the loan. `loanPayoffNote` shows the sell month
("Paid off at the asset's sale in Jul 2040 (age 64)"). Tests: `tests/unit/us/asset-months.test.js` (the engine).

Test: `tests/unit/us/other-assets-ui.test.js`, `node test_other_assets.js`.

**Years.** `src/shared/core/income/other-assets.js` holds the pure helpers. `assetBuyYear(a, ageA)` is 0 for an owned row, else
`max(0, round(buyAge - ageA))` (a past buy age buys this year). `assetSaleYear(a, ageA)` is `Infinity` for `'keep'`, else `max(buy + 1,
round(sell - ageA))`: an owned row is never sold in year 0, and a sale past the plan's last year is a keep. A sold row is valued in its
sale year (the sale value) but not held at that year's end (`otherAssets` counts `buy <= year < sale`), and is worth 0 after it.

**Value.** `assetValue(a, ageA, year, factor)` is 0 before the buy year and after the sale year; `factor` is the run's price level at
`year`. With `G = 1 + pct(growth)` and `R = G * (1 - pct(depreciation))`: owned, `price * factor * R^year`; bought at `b` on the market basis,
`price * factor * G^b * R^(year - b)`; on the budget basis `price * factor * R^(year - b)`. The buy year's value is the purchase price (no
depreciation in it) and the sale year's is the sale value. The run's price level at `b` cancels out of a held value, so the value needs no
per-run memory and is one double per year across passes, the Sankey included.

**Basis.** `newAssetRun(inputs)` is `null` with no rows (every plan today), else the run's asset state: per-row `buy` / `sale` years,
`value`, `basis`, `payoff`, `held` and the year's totals. An owned row's basis is its `paid` (nominal, as entered); a bought row's is set to its
purchase price (that year's value) in its buy year. In the survivor period's death year the dead partner's share of a held row's basis resets
to that share of the year's value (`assetDeadShare`: 1 for their own row, 1/2 for a joint one, 0 for the other's; no community-property rule), so
the survivor's gain on a later sale is the value at sale minus the value at death for that share. `assetYearTop` does all of this (and each row's
value, and the named loan's payoff, below) once a year at the year top.

**The sale.** In the sale year (a survivor keeps the rows) `assetAmountsForYear` (`streams-and-lumps.js`) adds the sale into `LUMP_OUT`
before `oneTimeAmount` is read. The gain is `max(0, value - basis)` for a property and 0 for a vehicle (`assetGain`); the gain goes into
`flowTotal` (the lump wages) and to `gainA` / `gainB` by owner (joint half each, a single person's to A, after a death all of it to the living
partner's slot, which the survivor remap moves), and the rest of the value is tax-free cash into `oneTimeAmount` (so into `bal.cash`). The sale
is not `activeBusiness`, so NIIT applies, and taxes, MAGI, ACA and IRMAA need no code of their own. The one-time gain rule's dead-owner
step-up (a dead owner's gain is tax-free) is **not** reused: the death-year basis reset replaces it, so only the dead share is stepped up.

**Purchase and carrying cost.** `listAmountsForYear` appends them to the totals it returns, after the old sums, only with assets: the
purchase price (the buy year's value, the run's price level) to `lumpExpense`, so it stays out of the guardrails' need, the bond target and the
refill cap; the carrying cost (`assetCarry`: `carry` in today's dollars times the price level, from the buy year through the year before the
sale) to `extraExpense`, so it is spending everywhere spending counts. `makeProjectedExpense` adds the same carrying cost at the plan's inflation
for the ladder and the FI tiles (it reads `ctx.inputs.otherAssets` only when it is a non-empty array) and never the purchase or a payoff. A
purchase in or after the survivor period's death year still happens (the survivor buys what the couple planned, as for a one-time purchase),
but a loan it names never starts (below), so the whole price comes from savings.

**Rows, net worth and the end.** The new row keys exist only in a run with assets, so a plan without them has the rows it always had:
`otherAssets` (the values held at the year's end: rows with `buy <= year < sale`), `assetBuy`, `assetCarry`, `assetSale` (the sale value),
`assetGain`, `loanPayoff` (only in a year it is above 0) and `assetSales` (only in a sale year: one `{ i, value, gain, paid, rest }` per
row sold, which the Sankey needs for each sale's split). `total = investable + homeEquity - loanBalance + otherAssets`, the term appended last and
only with assets. `investable`, `depletedAge`, the success rate and "lasts through" never read the value. `result.estate.otherAssets` is the last
row's `otherAssets` (0 with none) and `afterTaxEndValueUS` adds it untaxed, as `homeEquity`, only when it is above 0 (`x + 0` would turn -0
into +0); a kept asset's named loan still owed is in `loans` already.

**The named loan.** An asset may name a fixed-term loan row (`loan`): the asset is then the single source of the loan's start and end.
`loanStartYearOf(inputs, i)` (`spending-and-loans.js`) is the buy year for a loan a bought asset names, 0 for one an owned asset names, and
`loanStartYear` (PR 6) for any other row; `loanSchedule` reads it and the loan's own `startAge` is ignored. **A loan named by a bought asset
always borrows**, its buy year 0 included (a past buy age): `borrowed` is the principal grown to the buy year at the plan's inflation, times the
run's ratio, its balance is never read, and `loanPaymentForYear`'s cash arrives in year 0 too; the year loop's re-pricing covers year 0 for such a
row. The buy year's `loanCash` offsets the purchase in the flow, so savings pay `price - borrowed`. A loan bigger than the price brings the
rest in as cash, as any unnamed future loan does: a **deviation from the spec's "never below 0"**, kept for one rule on borrowed cash. A loan
named by an asset that is sold ends in its sale year `e` (`endYear`, `payoff = balances[e - 1]`, payments and balances 0 from `e` on; see
"Loan schedules"). **The payoff is netted from the sale's tax-free part** (`taxFree -= min(payoff, value - gain)`, the row's `paid`), and only the
rest (`rest = payoff - paid`, positive for an underwater sale or a low basis: the gain is in the flow, so the net is still value - payoff) goes into `lumpExpense`, a one-off left out of the guardrails and the reserve. Paying it through
`lumpExpense` alone would sweep the proceeds into taxable and then sell taxable or traditional money to pay the loan, moving MAGI, ACA and IRMAA in
the sale year for money the sale itself covers. The row carries `loanPayoff` for display; the Sankey's sale item is the net proceeds. The loan is
paid once: a death before `e` pays the balance in the death year (`loanYearPayment`) and nothing at `e` (`assetYearTop` reads a payoff of 0 after
the death year), a death in `e` pays it at the sale only. A loan an asset names that is due to start in or after the death year never starts.

**Display.** The US Sankey (`sankey-columns.js`) rebuilds each item with the same functions and factor, so `reconcile` finds no issue: an Other
inflows item per sold row (`'assetSale:' + i`, "Sold", the net proceeds `value - paid`; the gain is inside the lump wages), extra items per row for
the carrying cost (`'assetCarry:' + i`) and the purchase (`'assetBuy:' + i`), and `'loanPayoff:' + i` for a rest. The cash-flow chart
needs no code (its totals carry them). The labels, sidebar list, table, CSV and report columns are PR 8. Tests: `tests/unit/us/other-assets.test.js`,
`other-assets-run.test.js`, `named-loan.test.js`, `tests/survivor_symmetry.js` ([test-inventory.md](test-inventory.md)).

## Children

`state.children` is a seventh DYN list (ids `child<i>BirthYear` / `child<i>Student`; group `#childrenGroup`,
`data-cat="profile"`, in its own shared `childrenGroup` partial (`src/shared/partials/`), the first Profile group; its copy lives in each
planner's `DYN.children` spec, so Canada's note says it feeds the Canada Child Benefit, the Canada Groceries and Essentials Benefit and the provincial child benefits). A row is `{ birthYear, student }`;
`normalizeLists` (shared) clamps the year to the **fixed** bounds `CHILD_BIRTH_YEAR_MIN/MAX` (1950-2100, never
relative to the clock, so a saved year cannot drift on reload), drops rows without a usable year, and keeps
`student` only when literally `true`. An optional `joinYear` (E2, adoption; the row's "Joins the household in" field) is
kept by `normalizeLists` only when it is a year (same fixed bounds) later than the birth year, otherwise the key is left
off, so a legacy row keeps its exact shape; `dependentsInYear` and the US `hasChildAtMost` (the Medicaid child-13 test,
the one reader that loops over `inputs.children` itself, `hasChildAtMost(inputs, taxYear, maxAge)`) skip a child while `c.joinYear > taxYear` (a missing key
compares false), so a joined child counts for its whole join year and its age stays `taxYear - birthYear`. The field
uses the shared list renderer's opt-in `blank: true` / `placeholder` number options (`src/shared/core/inputs/dyn-fields.js`: a missing
value shows an empty box; clearing the box deletes the key; the third opt-in, `blankTo: n`, makes a cleared box read as `n` instead of deleting the key or reading 0: the income changes' end age uses `blankTo: 120`, open-ended, in `src/shared/ui/inputs/dynamic-list-editing.js`; `blankTo` may also be a function of the row, as the income changes' start age uses it). A select or check field may also carry `onSet(item, prev)`, called after a change of value (never for a typed box); it may change other values of the row and returns true to redraw the row's boxes, the focus returning to the field (the income changes' owner). Nothing is adjusted for children automatically (spending stays the
user's). `dependentsInYear(inputs, taxYear)` (shared, now in `src/shared/core/inputs/lists.js`, takes a CALENDAR year; the US
engines pass `taxYearOf(ctx, yearIndex)`) returns `{ age, student, qualifyingChild }` per child born by then, with
`age = taxYear - birthYear` (a birth year counts as age 0 for the whole year). `qualifyingChild` is the
federal rule: `age <= 18`, or `age <= 23` for a full-time student; each credit applies its OWN cutoff to `age`
(the Child Tax Credit is `age <= 16`; the child-care credit would be `age <= 12`). Qualifying relatives and
disabled-at-any-age children are not modeled. `dependentsInYear` returns a shared frozen empty array when there
are no children (hot path; do not mutate the result). **US plumbing:** `buildTaxProfile` puts
`profile.dependents` on every profile (including the survivor remap: children stay with the surviving
parent), and `acaHouseholdSize(ctx, singlePerson, isSurvivorPeriod, yearIndex)` (adults plus qualifying children)
feeds both `acaNetCost` (via `healthcareCost`) and the 400%-FPL guard in `conversionMagiCeiling`, so cost and
guard cannot drift apart. Profiles built elsewhere (the Roth solver and optimizer literals) have no
`dependents`: a consumer must treat a missing list as none. Canada reads it through `dependentsInYear(ctx.inputs, ctx.taxYear + year)` for the income-tested
benefits (7L: the Canada Child Benefit, the Canada Groceries and Essentials Benefit and the provincial child
benefits); no Canadian tax credit uses it. Tests: `tests/child_dependents.js` (in `npm test`), `test_children.js`.
Test: `node test_dynamic_lists.js`, `node test_spending_and_fi_widgets.js`.

## Loan schedules

- `mortgageSchedule()` / `loanSchedules()` — compute a fixed level monthly
  payment via `mortgagePayment(principal, annualRate, years)` from the
  **original** principal and term, never from the current balance and
  years-remaining (a real loan's payment doesn't shrink just because extra
  principal was paid down). Downstream code reads `schedule.payments[year]`/
  `schedule.balances[year]`, never `state.mortgage*`/`loan.term` directly.
  `annualRate` is a fraction: every caller passes `pct(rate)` (the inputs hold
  percent). Until V164/V71 `loanSchedules()` and the "Other loans" group summary
  passed the raw percent, so a 6% loan was amortized at 600% and paid off in
  year 0 (`tests/unit/shared/loan-schedule.test.js`).
- **Revolving rows (feedback B3, US V182 / Canada V86).** A loan row carries `type` (`'amortized'`, the default and anything
  `normalizeLists` does not recognize, or `'revolving'`: a credit card or line of credit), `minPct` (default 2, 0-100),
  `minFloor` (25) and `payment` (0; feedback B5: a revolving row with all three at 0 is stored with `minPct` 1, and
  `revolvingSchedule` reads a live 0/0/0 row the same way, returning `floored: true`, which the row note names), after the old keys (`fingerprintJson` and `impactKey` stringify unsorted, so the old
  keys keep their order). A revolving row's schedule is `revolvingSchedule(loan, months)` (`spending-and-loans.js`): each
  month the balance accrues `pct(rate) / 12`, then pays `min(owed, max(payment, min(owed, max(owed * pct(minPct), minFloor))))`;
  one APR for the whole run, no new charges (they are spending), the payment nominal. `loanSchedules` keeps only its
  `{ payments, balances }` (years 0 to the longer partner's horizon, never fewer than 71, as an amortized row; until B5 both
  kinds stopped at year 70, so a longer plan lost its balance), so every reader (the year's payment, the death-year payoff, the
  row's `loanBalance`, the Sankey, CSV and report) is unchanged. A missing key reads as the normalizer's default (raw rows in
  `tests/snapshot.js` and the Sankey tests), and every dispatch tests `type === 'revolving'`. The fields: the shared
  `DYN_LOAN_TYPE_FIELD` and `DYN_REVOLVING_FIELDS` (`dyn-fields.js`, spread into both `dyn.js` loan specs; the fixed-term
  fields' `showIf` is `isFixedTermLoan`), and a `kind: 'note'` line, `revolvingLoanNote(item)` (the payoff time and interest
  over 100 years, or a `warn` line when the first payment does not cover the month's interest). A note is a `<p class="dyn-note">`,
  not a `.field` and not an input, so neither field search nor the edit handlers see it. `dynApplyVisibility` refreshes each
  note and each row header on every list edit, typing included: row-local text like the name box's header, not a render (do
  not move the edit-time refresh into the render; since Months PR 3 each `render()` also calls `dynApplyVisibility('loans')`, for the
  payoff lines, below). `LIST_ROW_TITLES.loans(i, item)` titles an unnamed card "Card or credit line N" (header,
  Sankey band and sub-label, remove button, undo text). The hashes: `withoutInertListKeys` (`lists.js`) drops the names and a
  fixed-term row's four revolving keys, so the Monte Carlo seed, the US stored-plan fingerprint and the guidance memo key of a
  save with a fixed-term loan are what they were before B3. An older build loading a newer save reads a card as a term-0 loan
  (no payments). Tests: `tests/unit/shared/revolving-loan.test.js`, `test_revolving_debt.js`.
- **Survivor years.** `loanPaymentForYear` pays every other loan's remaining
  balance (the schedule's balance at the end of the year before) as a lump sum in
  the death year and charges nothing after it, so the rows' `loanBalance` (which
  `total` subtracts) is 0 when `isSurvivorPeriod` (`year >= deathYear`), in both
  `runProjection`s. Until V183/V87 it kept summing `l.balances[year]` from the death
  year on, as if the payments continued, which understated net worth and the estate
  (`tests/unit/shared/survivor-loan-balance.test.js`). The mortgage is not paid off.
- **A start age (PR 6, US V216 / Canada V102).** A fixed-term row may carry `startAge` (Partner A's age). The key is absent by
  default and stays absent (`normalizeLists` keeps it only as a finite number, rounded, clamped 0-120, after `payment`; the
  box is `blank: true`, so emptying it deletes the key). `loanStartYear(loan, ageA)` is 0 for a revolving row (a card gets no
  start age: it has no principal, and a future card balance is spending; the spec allowed both kinds), a row without the key, or
  one at or below today's age: that row runs from its remaining balance exactly as before. A future row (start year s > 0) owes
  nothing before s and borrows `principal × (1 + inflation)^s` (today's dollars, owner's decision 2026-11-30) at the start of s;
  principal 0 or term 0 borrows nothing. `loanSchedule(ctx, i, last, ratio)` builds one row (`loanSchedules` maps it over
  `loanHorizon(ctx)`); each schedule is `{ payments, balances, startYear, borrowed }` for both kinds (plus `endYear`, `payoff`
  and `fullYear0` since PR 7 and Months PR 1, below). **Re-pricing:** a path run
  (historical, Monte Carlo, market scenario) re-prices a future row in its start year by the run's price level over the plan's
  (`factor / (1 + inflation)^s`), as the rent-then-buy purchase is: both year loops replace `loans[i]` and record the ratio in a
  per-run `loanRatios` array that every row carries (null until a loan is re-priced; one row shape). `makeProjectedExpense` gets
  a copy of the plan-priced list, so the ladder and the FI figures stay plan-priced. **The cash:** `loanPaymentForYear` returns
  `{ loanPayment, loanCash, loanPaymentFull }` (`loanPaymentFull`: Months PR 1, below); `loanCash` (the rows' `loanCash`) enters the year's flow after the 162(l) carry (US: `flow +=
  loanCash` after `flowOwn`; Canada: `flow = flowOwn + loanCash`), so it pays for what it was borrowed for (a one-time expense)
  before anything is drawn; the guardrail and `firstWithdrawal` records read `flowOwn` (Canada records a year the cash turned
  into a surplus from `flowOwn` too), and so does the US `lambdaOf`; it is never income or MAGI. **Death:** none is borrowed
  from the survivor period's death year on, so a loan due to start then never starts (its schedule is 0 before s, so the
  death-year payoff is 0; the year-0 branch reads the row's balance only for a start year of 0). One per-loan rule,
  `loanYearPayment(ctx, l, i, year, deathYear, isSurvivorPeriod)`, serves `loanPaymentForYear` and both Sankey columns.
  **Display:** the cash-flow chart counts `loanCash` in "Wages & other income" (and `excessRmd` subtracts it); the Sankey shows
  a "Borrowed" Other inflows item per loan (its sub-label the loan's name) and rebuilds each schedule with `row.loanRatios`;
  CSV "Borrowed". **UI:** "Starts at age" (`DYN_LOAN_START_FIELD`, placeholder "Now"); "Remaining balance" hides while
  `loanStartsLater(it)`; `DYN_LOAN_STARTED_NOTE` warns while a future loan has no principal or term, and when a start age has passed with no balance entered (both in
  `dyn-fields.js`, which reads the store for Partner A's age). `syncControls` re-renders the loan list in both planners, so a
  change of Partner A's age refreshes both. Hashes: `withoutInertListKeys` drops a revolving row's `startAge` and a fixed-term
  row's start age at or below today's age, so an old save hashes as before. Tests: `tests/unit/shared/loan-start-age.test.js`,
  `loan-start-age-run.test.js`, the Sankey and cash-flow-balance suites' future-loan cases, `test_loan_start_age.js`.
- **A named loan (PR 7, US).** An other asset can name a fixed-term loan row ([Other assets](#other-assets-us-only)). `loanStartYearOf(inputs,
  i)` gives such a row its asset's start (0 owned, the buy year bought; its `startAge` is ignored) and every other row `loanStartYear`;
  `loanSchedule` reads it. A row named by a bought asset always borrows, in year 0 too. `loanSchedule` returns `{ payments, balances,
  startYear, borrowed, endYear, payoff, fullYear0 }` for every row (`fullYear0`: Months PR 1, below): `endYear` is the sale year of the asset naming it (`Infinity` for every other row,
  Canada's included) and `payoff` the balance going into it (`balances[endYear - 1]`, else 0), and payments and balances are 0 from `endYear` on.
  `loanYearPayment` returns 0 from `endYear` on; `loanPaymentForYear` keeps its `{ loanPayment, loanCash, loanPaymentFull }` shape: the payoff is paid out of the
  sale in the year loop, not through the payment.
- **A plan start month (Months PR 1, US V223 / Canada V105).** With `planStartMonth` m set (2..12; [engine.md](engine.md), "Plan start
  month"), a row that runs from year 0 makes its first payment in month m of year 0: `loanSchedule` starts year 0's month loop at
  `m - 1`, `revolvingSchedule(loan, months, off)` runs its months from `off = m - 1` (`payoffMonth` and `fixedFromMonth` count from
  the plan start), and `mortgageSchedule` and the deferred mortgage of a year-0 home purchase (`buildDeferredMortgage(..., off)`) do the
  same. A fixed term counts **`Math.ceil(term) × 12` payments from the first month** (a counter `k < n`), so a 10-year loan starting
  in November still makes 120 payments and ends in year 10; with no month this is the same years as the old `year - s < term` test.
  A row starting later (s > 0) runs whole calendar years, as before. Each schedule also returns `fullYear0` (and the mortgages
  `fullInterest0`): year 0's payment (interest) of a whole year from a 12-month replay of the opening balance, which `projectedExpense`
  and the reserve sizing read (`loanYearPayment(..., full)`, `loanPaymentForYear({ stub })`'s `loanPaymentFull`); a loan sold in
  year 0 has `fullYear0` 0. Tests: `tests/unit/us/plan-start-stub.test.js`, `tests/unit/canada/plan-start.test.js`.
- **A start month and the payoff month (Months PR 3, US V225 / Canada V107).** A fixed-term row that keeps a `startAge` may carry
  `startMonth` (an integer 2..12; January, the whole start year, is not stored; `normalizeLists` keeps it only there, after
  `startAge`). `loanSchedule` reads it (`rowStartMonth(loan)`, else 1) only for a row with a future start (`loanStartYearOf > 0`)
  that no asset names: its month loop starts at month `startMonth - 1` of the start year and runs `Math.ceil(term) × 12` payments,
  so the last year is partial (a 1-year loan from July pays 6 months in its start year and 6 the next, the last in June). A row
  running now pays from the plan start month as before and ignores a stored month; a row an asset names starts with the asset
  (at the asset's buy month, if set, since V252). The UI shows the month select (`DYN_LOAN_MONTH_FIELD`, "Start month", after "Starts at age")
  only where it is read. Each schedule (the revolving branch too, with the same keys in the same order: one shape for
  `loanYearPayment`) records its last payment, `lastPayYear` (year index) and `lastPayMonth` (1-based), `null` with no payment;
  an asset sale at or before the last payment sets both to null. `loanPayoffOf(schedule, lastYear)` reads them:
  `{ sale: true, year }` for a sale inside the projection that pays a balance, `{ sale: false, year, month }` for the last
  payment, `{ sale: false, year: null, month: null }` when still owed (a balance of 1 or more at the horizon, or a last payment
  after `projectionLastYear(inputs)`, the year loops' own length rule, or a loan that borrows but starts after the horizon and
  makes no payment), `null` with nothing to pay. `loanPayoffFor(ctx, i)` runs
  it on row i over `loanHorizon(ctx)`. The row's payoff line (`DYN_LOAN_PAYOFF_NOTE`, `loanPayoffNote(item)` in `dyn-fields.js`,
  after "Extra monthly principal"; a row not in `state.loans` gives `''`) reads it with the country's `storeContext`:
  "Paid off Jun 2031 (age 53)", "Paid off at the asset's sale in 2040 (age 48)", "Still owed at the end of the projection", or
  hidden. The year is `CURRENT_YEAR + yearIndex` and the age Partner A's; the month `monthYear` (`stub-label.js`). A card's note
  gains the date too: its `payoffMonth`-th month counted from the plan start month (January without one), and none for a payoff
  after `projectionLastYear` ("Paid off in 96 years 6 months, with $81,040 in interest."). The line shows the schedule's own
  payoff: with survivor modeling the run pays the balance off in the death year (`loanYearPayment`), which the line does not
  name. Every `render()`
  calls `dynApplyVisibility('loans')`, so the lines follow the plan start month, Partner A's age, inflation and an asset's sale
  age. **Kept yearly (approximations):** the borrowed cash arrives whole in the start year and keeps the year's withdrawal-timing
  fraction; `projectedExpense` reads the start year's partial payment as a loan's last partial year already did. The rent-then-buy
  purchase month (`buyMonth`) and the purchase year's split are in [engine.md](engine.md), "Loan start months and the purchase month". Hashes:
  `withoutInertListKeys` drops `startMonth` wherever it drops or lacks `startAge`. Tests: `tests/unit/shared/loan-month-keys.test.js`,
  `tests/unit/shared/loan-months.test.js`, `tests/unit/{us,canada}/loan-months-run.test.js`, `test_loan_months.js`. A loan an asset names starts at the asset's buy month and stops at its sell month ("Other assets ", "Months").

## Undo entries for list edits

A row edit is one undo entry: a typed box merges under `list:<listKey>:<i>:<field>` until its `change` or the container's `focusout`; a select, a check, add and remove are one entry each. The field's `onSet(item, prev, s)` and the list's `onRemove(i, s)` run inside the entry's `fn`, so their repairs (the asset-loan link: the unlink and the remap) undo with it. See [inputs-and-ui.md](inputs-and-ui.md), "Undo history".
