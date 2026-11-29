# Owner feedback batch, 2026-11-29: nest egg fix, spending breakdown, healthcare first, income changes, optimizer check

Status: design, approved pieces from the 2026-11-29 brainstorm. Built on PR #131 (`claude/transaction-calculation-accuracy-aadc91`,
US V209) and moved onto `main` once #131 merges. The asset list (property and vehicles) is its own design:
[2026-11-29-assets-design.md](2026-11-29-assets-design.md).

Eight pieces (7 and 8 added while planning), each its own PR (smallest and most user-visible first; 6 was added after the brainstorm and can ride with 1, both
being small end-value / tile bugs). Pieces 1-3 and 6 are small changes; piece 4 is a small feature that copies an existing list;
piece 5 is a diagnosis, not a build.

## 1. The "Nest egg for your retirement" tile shows $0 (bug, both planners)

**What happens.** `result.retirementExpense` is `ladder.ladderTranches[0]` (US `run-projection.js` ~3234, Canada ~427), the
first tranche of the bond ladder. With `bondYears` 0 the ladder is empty, so it is `undefined`: the tile reads $0 / 0% funded,
its basis line reads `$0/yr`, and the "first age liquid assets reach your retirement nest egg" tile compares every row against
`NaN` (never true: "Beyond plan horizon"). With a fractional `bondYears` under 1 (0.5) the first tranche is half a year, so the
tile shows half the nest egg. The print report (`print-report.js`, both) reads the same field.

**Fix.** `retirementExpense: projectedExpense(retirementYear)` in both `runProjection` results (the same function the tranches
are built from, so every plan with `bondYears >= 1` is unchanged to the cent). No other reader of `ladderTranches` changes.

**Tests.** A Vitest case per country: `bondYears` 0 and 0.5 give the full year's projected expense; `bondYears` 3 is unchanged.
A UI check that `#fireNumber` is not `$0` with `bondYears` 0. Badges bump (US and Canada).

**Approaches.** One sensible way: the expense is a projection fact, not a ladder fact. (Guarding `?? 0` in the tile would hide
the bug, not fix it.)

## 2. Spending broken down by type in the cash-flow chart (both planners)

**Want.** The chart's single "Spending" amount split into the spending types the Sankey diagram already shows, in the In / out
and Bars + lines styles. Simple stays as it is.

**Source.** Each country's `sankeyColumns(ctx, row)` (`src/<country>/core/income/sankey-columns.js`) already reconciles a
year's spending into groups: Essentials (Housing, Healthcare, Payroll health premiums, Long-term care, each loan), Everyday
spending, and the extra and one-time expenses. The chart reuses that split; it computes nothing new.

**Categories (Claude's call, to keep the legend readable).** Five fixed bands instead of one per list row:
Housing, Healthcare (healthcare + payroll premiums + long-term care), Loans (all loan rows), Everyday spending, Other expenses
(extra and one-time expenses; later the asset carrying costs). The hover tooltip lists the Sankey's own items under each band,
so a named loan or expense is still visible. A band under one display dollar is dropped, as today (`counts`).

**In / out.** The out side's `spending` segment becomes the five stacked bands, in the order above, in shades of the
spending color, so "Spending" still reads as one block.

**Bars + lines (Claude's call; check this one).** In this style spending is a solid line over the income bars, not a bar. A
line cannot be split without clutter, so the line stays and the tooltip shows the breakdown under its total. The alternative,
stacking spending as bars below the axis, is what In / out already is.

**Tests.** A Vitest check that the five bands sum to `row.expenses` to the cent over a run with loans, tiers, extra and lump
expenses (both countries; `sankeyColumns` already reports a reconcile issue when it does not). Extend `test_cash_flow*.js` for
the legend and the tooltip. README's chart line. Badges bump.

## 3. Pre-retirement healthcare first in Spending (US)

**Want.** Healthcare before Medicare is easy to miss today: the pre-65 premium (`healthcare`) and the ACA switches sit inside
"Retirement income & healthcare (Social Security, pensions)", after Social Security.

**Change.** A new group "Healthcare before Medicare", first in the Spending category, open by default, holding:
`healthcare` (pre-65 premium), `acaEnabled` and its sub-options (`acaEnhanced`, `medicaidWhenEligible`). The payroll premium
fields (`healthPremiumA/B`, the covers-spouse boxes, `payFrequency`) move in with them from "Household spending", since they are
the working years' half of the same cost. Medicare, IRMAA and long-term care stay where they are. Markup only: no field ids
change, so saves, field search, the wizard's references and the guidance links keep working; check each with a grep for the
group's old id or position. The old group's title loses "& healthcare" only if nothing healthcare is left in it (Medicare is,
so the title stays).

**Tests.** `test_*` scripts that open the old group to reach these fields (grep the ids). Mobile width check. Badge bump.

## 4. Income changes (US first)

**Want.** A list like "Spending changes" for pay: a promotion, a job loss, a gap between jobs.

**Row.** Partner (A/B), start age, optional end age, new yearly pay in today's dollars, optional name. From the start age
(the partner's age) the row's pay replaces that partner's base income (`incomeA` / `incomeB`) and keeps growing at the income
growth rate; when several rows are active the one that started latest wins (the spending tiers' rule). $0 is a job loss.
Retirement still ends pay at the retirement age: a change after retirement does nothing, and the row says so.

**What follows from it, unchanged code:** payroll tax, 401(k) / IRA contributions and the match (percent of pay), the
IRA phase-out, Social Security earnings where the planner reads them, the Sankey's wage items, and the MAGI the conversion
plan and ACA see. A $0 year lowers income, which the cliff plan already uses.

**Where.** A seventh DYN list (`incomeChanges`) beside `spendingTiers`, in the Income category's first group. The engine reads
it in the one place base pay is computed for a year (the US `incomeFactor` / wages site), as `baseSpendingNominal` reads the tiers.
Normalizer: `normalizeLists` (ages clamped like tiers, partner `'A'` unless literal `'B'`). Self-employment income kind follows the
same row (pay is pay). Survivor remap: a dead partner's rows stop. Canada: a later port (same shape, different payroll).

**Tests.** Vitest: a promotion row raises wages and contributions from its age; a $0 row with an end age gives one year of no
wages and resumes; two overlapping rows take the later start; a row after retirement changes nothing. `test_dynamic_lists.js`
extended. README, `lists.md`. Badge bump.

## 5. Optimizer check (diagnosis)

**Question.** Optimize "almost never" beats the automatic plan. By design it only moves the three per-phase lambda multipliers
(before 65, 65 to RMDs, RMD years; grid 0-2), never lets a candidate deplete or draw on the home earlier than the automatic plan,
and needs a win by more than max($1, 0.1%). The automatic plan already solves each year, so few wins is plausible.

**Check.** Run `optimizePlan` on the owner's 2026-11-29 scenario from outside the repo (the scenario's figures never enter the
public repo): every trial's score against the automatic plan's, the best margin, and whether any trial was rejected only by the
margin or the depletion guard. Then on two or three synthetic households from the tests. Outcome: a short written finding;
a change only if it shows a defect (a fix then gets its own design).

## 6. The after-tax end value subtracts the other loans still owed (bug, US only)

**What happens.** The after-tax end value (US `afterTaxEndValueUS`, `src/us/core/cliff-plan/solver.js:544-548`, read by the
objectives and Optimize; Canada's after-tax estate, N8) adds `estate.homeEquity = max(0, home − mortgage)`, so the mortgage is
subtracted, but the Loans list's balances in the last year are never subtracted. A plan that ends with a car loan or a card still
owed reports and optimizes on a value that is too high. (Outside survivor modeling nothing pays loans off at the end; in survivor
modeling `loanPaymentForYear` pays them in the death year, so the last year's balance is 0 and nothing changes.)

**Found while planning:** Canada's `afterTaxEstate` (`src/canada/core/analysis/estate.js:25`) starts from the last row's `total`,
which already subtracts `loanBalance`, so only the US is wrong.

**Fix.** The US `estate` object gains `loans` (the last year's `loanBalance`, the row's own figure, 0 in survivor years), and
`afterTaxEndValueUS` subtracts it, so everywhere it is shown follows (the Roth optimizer card, the plan card's objective
breakdown, the claiming search; there is no US end-value tile or report line). An
intended behavior change: snapshot and golden figures move only for plans whose loans outlive the plan; the commit says so.

**Tests.** Vitest (US): a loan whose term runs past the plan lowers the end value by exactly its last-year balance; a
loan paid off before the end changes nothing. Badges bump.

## 7. The main home's growth follows the run's inflation (both planners; to confirm with the owner)

**What happens.** `growBalances` grows the home by a fixed `homeGrowth` every year (US `src/us/core/projection/balances.js:21`;
Canada's equivalent), in historical and Monte Carlo runs too, so a 1970s backtest grows the house 3% while prices rise 10%. The
asset list (its own design) uses a rate relative to inflation; the main home should match.

**Fix.** The home grows each year by `(1 + homeGrowth) × (1 + i_year) / (1 + i_input)`: the input stays the nominal "Home value
growth" the user knows, the normal projection (where `i_year` is the input) is unchanged (check that it is to the cent; if the
division moves the last bit, special-case the normal run), and a backtest or Monte Carlo path follows its own year's prices.
`futureHomePurchase` (rent then buy) prices the purchase the same way. An intended change to historical and Monte Carlo results
for owners only; the commit says so.

**Owner's decisions (2026-11-29, while planning).** Market scenarios move the home too ("home value appreciation should be tied to
the inflation for that year"); rent, property tax and insurance keep their own rates (C3). And a rent-then-buy plan chooses its
**price when I buy**: "Follows home prices" (the default, today's rule: the same home whatever it costs, grown by Home
appreciation to the buy year) or "Stays in my budget" (the price in today's dollars grows with inflation only, as a buyer who
would buy less home rather than pay more; in a backtest, the path's inflation). After the purchase the home grows by Home
appreciation either way. The Other assets list gets the same choice per row (its spec).

## 8. The bond ladder's build target: loan payments in, a home purchase out (both planners; owner's decision 2026-11-29)

**What happens.** The reserve built before retirement (`planBondLadder`'s `ladderTarget`) is the sum of `projectedExpense(year)`
over the first `bondYears` retirement years (`src/shared/core/income/projected-expense.js:10`): spending and its tiers,
retired healthcare, LTC, housing and recurring extra expenses, at the plan's inflation. Two things differ from the reserve kept
after the build (`reserveSpend * bondYears`, engine.md "The standard mode's maintained reserve"): the build leaves out the Loans
list's payments, which the kept reserve counts, and it counts a rent-then-buy purchase's whole cash in the buy year (US
`housingForYear` :52), which the kept reserve leaves out. So a plan with a loan paid in retirement builds less than it then keeps,
and a purchase inside the window builds a reserve a house-price larger.

**Fix (owner: "Loans and home purchase don't need to be sized... Yes please include loans").** `projectedExpense(year)` adds the
year's scheduled loan payments (`loans[i].payments[year]` from `loanSchedules`, nominal, as the year loop pays them; never the
survivor-year payoff of `loanPaymentForYear`, which is a one-time amount) and leaves out the purchase cash (the buy year's
`purchaseCash`, Canada net of the FHSA as `reserveSpend` does). It stays plan-priced (no lookahead). `currentExpense`,
`retirementExpense` (the nest egg tile, piece 1) and `ladderTarget` read it, so they follow.

**Tests.** Vitest per country: a loan whose payments run into the window raises `ladderTarget` by exactly those years' payments;
a loan paid off before retirement changes nothing; a purchase in the window no longer enters `ladderTarget`. An intended change
for plans with a loan paid in the first bond years or a purchase in the window; every other plan stays exact to the cent, and the
commit names the moved snapshots. Badges bump.

## Non-goals

Canada ports of 3 and 4 (later); per-list-row bands in the chart legend; changing what Optimize searches over.
