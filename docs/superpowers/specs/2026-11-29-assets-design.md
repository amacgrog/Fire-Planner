# Other assets: property and vehicles, bought and sold on a schedule (US first)

Status: design from the 2026-11-29 brainstorm. Built after the feedback batch
([2026-11-29-feedback-batch-design.md](2026-11-29-feedback-batch-design.md)), on `main` once #131 has merged.

## Why

Large things a household owns that are not investments change a plan in ways the planner cannot show today:

- **The owner's parents** own two houses: their home and a second home (not rented). They want to see a plan where the second
  home is sold at some age, with the capital-gains tax on the sale.
- **The owner, later in life**, expects a lot of spending room and may buy a nice car or a boat. Its price, its yearly
  costs and its loss of value should show in the plan, unlike a car whose value is negligible.

Assets are held for a period: nobody buys a car and keeps it for 40 years, and a second home is often sold at some point. Some
are kept for good.

## Goals

- A list, "Other assets", each row a **property** or a **vehicle** with: a name; bought at an age with a price, or **already
  owned** with its value today and what was paid for it (property only, the gain's basis); a yearly growth rate and a yearly depreciation rate (both on every type);
  an optional yearly carrying cost; a sale age, or **Keep** (never sold in the plan).
- **Buying** takes the price out of savings in the buy year, as a one-time expense does (the same withdrawal path, the same
  taxes on whatever has to be sold to pay for it).
- **Holding**: the value moves each year with inflation, its growth and its depreciation; it counts in net worth, kept apart from investable assets the way
  home equity is. The carrying cost is spending from the buy year through the year before the sale (or the plan's end), rising with
  inflation, and stops on its own.
- **Selling** puts the sale value into savings in the sale year. Property pays long-term capital-gains tax on the gain (sale
  value minus what was paid, never below 0); a vehicle pays none. The sale's gain reaches federal and state tax, the net
  investment income tax, ACA and IRMAA, as any one-time long-term gain does.
- **Paying for it** is the owner's choice per asset: **cash** (from savings) or **a loan** from the existing Loans list (the
  owner's choice). Loans gain a **start age** for that (below), so "buy a boat at 66 with a loan" can be entered. The asset row
  names one loan row; its remaining balance is paid from the sale (the loan stops in the sale year, as every loan does in the
  death year today).
- **Rent**, if any, is an Additional income row (the owner's choice); nothing here models rent.
- The value shows in the table, the CSV, the print report and the net-worth line; the carrying cost and the purchase show in the
  Sankey and cash-flow charts (the cash-flow band "Other expenses" from the feedback batch).

## Non-goals

- Rental depreciation, depreciation recapture and the yearly tax on rent (an Additional income row's own kind covers rent's tax).
  The info tip says so.
- The home-sale exclusion (Section 121): the primary home stays the existing Housing inputs; these assets are never the main home.
- Selling an asset early to cover a shortfall (the plan never touches it before its sale age). A later step if wanted.
- Canada. A separate port later: Canada taxes half of a capital gain, has its own principal-residence rules, and its engine is not
  a copy of the US one.
- Sales tax, closing costs or a commission on the sale as their own fields: buying costs go in the price; selling costs come off
  the sale value the user expects (Claude's call, stated in the tip).

## Anti-goals

- A second ledger the MAGI iteration has to snapshot. The value is a pure function of the inputs and the year (below), so it
  never sits in `bal` and never needs a clone/restore pair.
- An asset quietly becoming investable: it must never raise "investments last through" or the success rate except through the
  cash its sale puts into savings.

## Approaches

- **A. A new list built into the projection (picked).** The engine reads the rows each year: the purchase joins the year's
  one-time expenses, the carrying cost the year's spending, the sale the year's one-time income through the existing long-term
  gain kind (`oneTimeIncome` `kind: 'gain'` with `gainPct` = gain / sale value), and the value is computed for the row.
- B. A shortcut list that writes hidden one-time expense and one-time income rows. Dropped: the value never reaches net worth,
  and the same fact would live in two places.
- C. A full account the withdrawal order can sell from early. Dropped for now: not asked for, and it is a ledger (anti-goal).

## First PR: loans with a start age (both planners)

Loans today all start now: a row's schedule runs from year 0 (`loanSchedules`, `loanPaymentForYear`, shared in
`src/shared/core/income/spending-and-loans.js`; the row fields in each `src/<country>/core/inputs/dyn.js`). This PR is useful on
its own (a future car loan, a planned renovation loan) and is the assets' prerequisite.

- A loan row gains `startAge` (Partner A's age; empty or at/below today's age = running now, every existing save unchanged to the
  cent). A future row's `balance` is not asked: it starts at `principal` in its start year, and its schedule (payments and
  balances, amortized or revolving) is the same schedule shifted to begin that year, zero before it. Fields: a "Starts at age"
  box; the "Current balance" box hides while the start age is in the future.
- **The borrowed money (Claude's call).** A future loan not tied to an asset brings its principal in as tax-free cash in its start
  year (it paid for something the user enters as a one-time expense). A loan named by an asset pays that much of the purchase
  instead, so the asset's purchase takes only `price − principal` from savings (never below 0); the asset's buy age sets the
  loan's start age, and the loan box shows it read-only.
- The survivor rule, the death-year payoff, the Sankey, CSV, report, `loanBalance` and the new end-value subtraction (feedback
  batch piece 6) read the shifted schedule unchanged.
- Tests: Vitest in both countries (a start age of today is byte-identical to no start age; a future loan's first payment year and
  payoff year; the cash arriving in the start year). `lists.md` and README. Badges bump.

## Design (as decided)

**Row (`otherAssets`, a DYN list, ids `asset<i>…`):** `name`, `type` (`'property'` | `'vehicle'`), `owned` (bool: already owned),
`buyAge` (Partner A's age; hidden when owned), `price` (today's dollars: the purchase price, or today's value when owned),
`paid` (property only: what was paid, the gain's basis; when not owned it is the price grown to the buy year, so it is hidden),
`growth` (percent a year relative to inflation, −20 to +20; default +0.5 property, 0 vehicle), `depreciation` (percent of
value a year, 0 to 50; default 0 property, 15 vehicle), `carry` (today's dollars a year, default 0), `sell`
(an age or `'keep'`), `loan` (index of a loan row or `-1`), `owner` (`'A'` | `'B'`, the gain's owner, as one-time income),
`priceBasis` (`'market'` | `'budget'`, default `'market'`; hidden when owned: see "Price when bought" below).
The normalizer guards every enum and clamps ages to the plan; a `sell` at or before `buyAge` is moved to `buyAge + 1`.

**Value in a year:** bought: nominal price at the buy year (see "Price when bought"), then moved by the year factor
below each year held.

**Price when bought (owner's decision, 2026-11-29, the same choice as the main home's "Price when I buy", feedback piece 7).**
`'market'` (the default, "Follows prices"): the price is today's price of the same thing, grown each year to the buy year by
`(1 + that year's inflation) × (1 + growth)`: no depreciation before the purchase, since it is the price of a new one (a boat
whose prices outrun inflation costs more). `'budget'` ("Stays in my budget"): today's price grown by inflation alone, as a
buyer who would buy a smaller car or boat rather than pay more in today's dollars. After the purchase both move by the full
year factor below. The basis of a bought asset is its nominal purchase price under either setting. A vehicle at its default
growth 0 prices the same both ways, so the choice shows only when `growth` is not 0. Any reader that sizes the bond ladder or
`projectedExpense` from a purchase uses the plan-priced value (the plan's inflation), as the main home does: no lookahead. The
row's labels ("Follows prices" / "Stays in my budget") differ from the home's "Follows home prices" on purpose: a row is any
property or vehicle. Owned: today's value moved the same way. Zero before the buy year and from the sale year on (the sale year's value is the
sale value). A pure function `assetValue(ctx, asset, year)`, so the year loop's passes read the same double.

**Sale value** = the value in the sale year. **Gain** = max(0, sale value − basis) for property, 0 for a vehicle; basis is
`paid` (owned) or the nominal purchase price (bought). The sale enters the year as one-time income `{ kind: 'gain', owner,
gainPct: gain / sale value }` through `lumpAmountsForYear`'s existing path (the same `taxFree` / `flowTotal` split), so taxes and
MAGI need no new code. A named loan's balance that year is paid from the same year's flow (its schedule ends there).

**Inflation and rates (owner's decision, 2026-11-29).** `growth` is **relative to inflation** (real). Each year an asset's value
is multiplied by `(1 + that year's inflation) × (1 + growth) × (1 − depreciation)` (inflation: the run's own, the input in the
normal projection, the year's history in a backtest, the path's in Monte Carlo). Both fields are on every type (owner's decision):
a newer tract-built house can lose value as it ages (growth 0, depreciation 1-2%), a land-heavy lot can gain while its building
wears. Defaults: property growth +0.5% (US home prices have run roughly 0-1% a year above inflation over the long run),
depreciation 0; vehicle growth 0, depreciation 15% (new-car prices have lagged overall inflation for decades, so this is a little
above pure wear). So a 1970s backtest grows a house about as fast as prices, a 1929-33 one
shrinks it, and a car's value moves with the price level as used-car prices did in 2021-22. The carrying cost grows by the run's
inflation factor, as one-time expenses do (`itemGrowthFactor`); a budget price uses that same factor, a market price that factor
times `(1 + growth)` a year. `assetValue(ctx, asset, year)` takes that
factor and stays one double per year across passes. The sale enters the lump path as a flat nominal amount (`flat`), `gainPct = 100 × gain /
sale value`, matched on Partner A's age.

**Survivor and death (Claude's call, after the builder check).** `owner` is `'A'`, `'B'` or `'joint'` (default joint). The
existing one-time gain rule (a dead owner's gain is tax-free, `streams-and-lumps.js:74-78`) is a full step-up and is not reused
as is: at a death the dead partner's share of the basis (all of it for their own asset, half for a joint one; no community-property
rule) resets to the value in the death year, and the gain on a later sale is taxed to the survivor. The rows continue under the
survivor. The death-year loan payoff already covers a named loan.

**Net worth and results:** the row gains `otherAssets` (the summed values); `total = investable + homeEquity + otherAssets −
loanBalance`. The after-tax end value used by the plan's objectives includes a kept asset at its end value, with no tax on it
(the home equity's treatment today: `afterTaxEndValueUS` adds `estate.homeEquity` untaxed, `solver.js:544-548`; checked by the
builder review). A per-year cliff-plan score (`afterTaxValue`) can leave it out: it is the same for every candidate in a year.
A kept asset's loan still owed at the end is subtracted by the feedback batch's piece 6 (the end value subtracts loans still owed).
A purchase is a one-time expense, so it stays out of the guardrails' need, the bond-reserve target and the refill cap, as one-time
expenses do. "Investments last
through", the success rate and the FI tiles never read it.

**UI:** a group "Other assets" in the Assets category after the Housing inputs, the same list controls and undo as the other
lists; the row header shows "Sold at 62" / "Kept". Field tips: what the carrying cost covers (property tax, insurance,
maintenance; excise tax, insurance, registration), that rent goes in Additional income and loans in Loans, and what is not
taxed (vehicles, depreciation).

## Left to the builder

- Where in the US year loop the three reads go (the lump expense site, the spending site, the lump income site), and the
  scratch-object rules there.
- The fingerprint and seed keys (`withoutInertListKeys`: the name is inert).
- The table column, CSV column and report line wording.
- Tests: Vitest for the value curve, the gain and its tax against a hand-computed figure, Keep, a named loan's payoff, the
  survivor; a UI script for the list and that toggling a row changes `fireProjectionRows`.
