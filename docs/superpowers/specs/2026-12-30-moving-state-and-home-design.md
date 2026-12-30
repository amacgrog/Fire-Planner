# Moving to another state, and moving house

Status: draft, 2026-12-30, for independent review and then the owner's answers (section 7). Nothing is built. Written against `main` at `75c59cd`.
Batch items E4 (state move) and the home part of E5 (`docs/next-batches-plan.md`, "Batch E: life events"). E5's investment
property and 1031 parts were not asked for. Divorce stays excluded.

The owner's words: "build moving house and moving states? It should account for the sale of the house (amount sold for,
reconciling outstanding mortgage principal, accounting for costs of sale (realtor commissions)) and purchase should account for
down payment, financing, and closing costs."

## 1. Two features, three PRs

They are separate lists, usable alone or together: somebody can change states while renting, or downsize across town.

| PR | What | Planner | Why this order |
|---|---|---|---|
| 1 | Moving states | US | Small in the engine; next on the roadmap |
| 2 | Moving house | US | Needs the gain's tax, and must meet PR 1 in a year with both |
| 3 | Moving house | Canada | PR 2's shared code, with no tax on the gain |

A province move stays later: it touches benefits, probate and Quebec as well as tax.

## 2. Moving states (PR 1)

**Input.** A list under the state selector, "+ Add a move to another state". A row is `{ state, age }`: the state and "From Partner A's age"
(one person: "From age"). `stateMoves: []` by default. The selector stays the starting state; its hint says "Where you live now".

**Rule.** A move lasts until the next one. In a year, the state is that of the row with the highest age at or under Partner A's age that year, else
the selector's. Two rows at one age: the lower one in the list wins. Partner A's age is a clock and goes on after Partner A's death, as in the other lists.
The move year is taxed wholly in the new state (part-year returns are not modeled; the row says so).

**A row without a state** is a new row's start and changes nothing; it says "Choose a state: until then this move isn't in the plan." A row at or below today's age counts from
this year and says "You've reached this age: if you live there now, choose it as your resident state." A stored code that isn't in `STATE_RULES` becomes no state.

**What follows the state**, each read for its own year. The E4 note's list was taken at `3ebee0e`; this is today's (every `inputs.stateTax` read in `src/us/core`):

| Reader | File |
|---|---|
| `stateRuleForYear`, `stateIncomeTax` | `tax/state-tax.js` |
| `taxFor` (no-tax fast path, the lagged federal pass, the federal cap, per-person fields) | `tax/federal-tax.js` |
| `fplForHousehold` (Alaska's and Hawaii's poverty lines), `acaCoverageKind`, `acaNetCost` (the Medicaid line) | `healthcare/aca.js` |
| `magiThresholds` (the cliff plan's Medicaid line) | `cliff-plan/solver.js` |
| `lambdaEstimate`'s future samples | `cliff-plan/solver.js`, below |

- **`lambdaEstimate`** prices a future year's tax under this year's law and indexing (`P.year`), with only the federal rate taken from the sampled year (`P.rateYear`). The state must
  come from the sampled year too: a conversion before a move to Florida is worth less because the later withdrawal is untaxed there. So the *state* is picked by
  `rateYear` where a profile has one, and the *indexing* stays on `year`.
- **The state basis** (`stateBasis`: contributions Pennsylvania, New Jersey and Massachusetts already taxed) goes back to 0 in a year whose state differs from the year before's.
  The new state gives no credit for it here, and it does not come back if you return. That overstates tax a little for a few plans.
- **The after-tax ending value** uses the last year's own profile, so it uses the last state.
- **Before the plan start** (a plan that starts mid-year) is year 0, so it is taxed in year 0's state.
- Historical and Monte Carlo runs and market scenarios use the same function and need nothing more.

**What does not follow it**, said in the row's tip and the help: health insurance premiums, living costs, property tax and home insurance (enter those
yourself; a home move, section 3, brings the home's), moving costs (a one-time expense), local tax, and an old state's claim on income earned there after you leave.
Federal law bars states from taxing a former resident's retirement income (4 U.S.C. 114), so leaving that out is right for pensions, IRAs and 401(k)s.

**Results.** The optimizer needs no change: Optimize already sizes conversions year by year, so it can hold them until after a move. The automatic plan uses one bracket for the whole
window and can't; the help says to press Optimize. A test measures that Optimize does shift them.

**Display.** The group's summary reads "Massachusetts, then Florida at 62". The treatment note under the results has a paragraph per state in the plan. The printed report's
"Resident state" lists the moves. The CSV has a "State" column in a plan with a move. No new chart mark.

**Old plans.** An empty list, or only rows without a state, changes nothing to the last bit: results, Monte Carlo seed and stored-plan fingerprint (the key joins the hash
only with an active row).

## 3. Moving house (PR 2, then PR 3)

### Inputs

A list in Housing, "+ Add a home move", shown for Own and Rent → Buy. A renter who will buy a first home uses Rent → Buy, as today. A list, not a
single move, because a downsize at 65 and a rental at 82 is an ordinary plan, and turning one stored move into a list later would mean migrating saves.

| Part | Field | Start value |
|---|---|---|
| When | Partner A's age; month (blank: January) | 65 |
| Sale | Sells for, today's dollars | blank: the plan's own value of the home then |
| | Selling costs, % of the price (commission, transfer tax, fees) | 8 |
| Then | Buy another / Rent | Buy |
| Buy | Price, today's dollars; follows home prices or stays in my budget (as Rent → Buy) | blank; follows |
| | Mortgage or cash; down payment %, rate %, length | mortgage; 20, the plan's mortgage rate, 30 |
| | Closing costs, % of the price (with cash too) | 3 |
| | Property tax, insurance, upkeep a year | blank |
| Rent | Monthly rent, today's dollars | blank |

- **8%** is the middle of the 6% to 10% that sellers' guides give with commission included (searched 2026-12-30; mostly trade sites, no primary source). It matches `home-equity.md`.
- **Later rows** sell the home the earlier row bought. After a move to renting there is nothing to sell, so the sale fields are hidden.
- **Unfinished:** a row without a price (buy), a rent, or one of the new home's yearly costs is not in the plan, and says what is missing. 0 is an answer for the rent and the costs.
- **US only:** "What you paid for your home, with improvements" (`homePaid`, blank) appears in Housing once a move sells the home owned today. Without it no tax on the gain is counted, and the row says so in amber.
- A second move in the same year, a move before the Rent → Buy purchase, and a move past the plan's end do nothing and say so.
- Keeping the old home and buying another is not a home move: add the second one under Other assets.

### The sale

All in the move year, priced at the year's start whatever the month, as Rent → Buy and Other assets do.

    price      = "Sells for" at that year's prices (it grows with the home's growth), or the plan's value of the home
    costs      = price × selling costs %
    owed       = the mortgage balance after the last payment before the move month
    drawn      = home value the plan already spent as a last resort (see below)
    left over  = price − costs − owed − drawn

- **Left over above 0** goes toward the next home first, then into cash and, above the cash reserve, the brokerage account.
- **Left over below 0** (the sale doesn't cover the loan and the costs) is paid from savings that year, as a one-time expense.
- **Drawn.** When savings run out the engine lowers `bal.home`. The home's untouched value is kept beside it, so a later sale at a typed price repays what was drawn instead of paying it out twice.

### The purchase

    needed from savings = down payment + closing costs − what the sale left over

- **Netting in one step is a must.** If the sale went to cash and the purchase to expenses, the year would sell stocks and draw a 401(k) for a down payment the sale had already covered.
  Only the net reaches the cash flow: above 0 into the year's tax-free cash, below 0 as a one-time expense (`lumpExpense`, which the guardrails, the bond reserve and `reserveSpend` already leave out).
- **Savings that don't cover it.** The engine sells and draws everything it can, with the tax that costs. It may not then "spend" the home just bought: in a purchase year the last-resort
  home draw is off, the rest is a shortfall, and the verdict is Short at that age. The row says "Your savings fall $X short of this home." Rent → Buy keeps its present behavior: changing it would move existing results.
- **Financing:** the loan starts in the move month at the row's rate and length, with the same functions as Rent → Buy (`buildDeferredMortgage`). Not modeled: mortgage insurance under 20% down, and whether a bank would lend.

### The years after

Property tax, insurance, upkeep, or rent switch to the row's from the move month, and grow at the plan's existing rates for each. The month splits the year's costs as `buyMonth`
does today. The new home grows at the plan's home appreciation. Federal itemizing reads the year's property tax and mortgage interest from both homes.

### Tax on the gain (US)

    gain    = price − selling costs − what the home cost
    taxable = the gain above the exclusion, never below 0

- **Exclusion (IRC 121):** $250,000, or $500,000 on a joint return; a survivor keeps $500,000 for a sale within two years of the death (Publication 523). Two single filers get $250,000 each on half the gain. The amounts
  are fixed by law and not indexed. They are read through `figures(ctx)`.
- **The two-year test:** a home bought in the plan and sold less than 24 months later gets no exclusion; the partial one for work or health is not modeled. The home owned today is taken to pass.
- **Cost:** `homePaid`; for a home bought in the plan, its price. At a death, half of a couple's cost steps up to the value then, as a joint asset's does.
- **Taxable part:** a long-term gain on the owners' return (half each), so it is in MAGI (the ACA credit that year, IRMAA two years later) and in the 3.8% tax. The excluded part is in none of them.
- **State:** the state taxes the same taxable gain, with its own gains rules. Two rows need an exemption, because their law exempts a home entirely: **Pennsylvania** (REV-625) and **Washington**, whose tax leaves out real estate
  (its row's own note, WAC 458-20-301). Each state's conformity to section 121 is checked while building PR 2.
- A loss is not deductible and counts as 0.

**Canada (PR 3):** no tax, as the principal residence exemption covers a home lived in throughout. No `homePaid`, no gain. The province programs that read rent, property tax and the home's value read the new home's.

### Which state taxes the sale

The state of the move year, by section 2's rule. In law the state where the house stands taxes the gain, whoever you are by then. So a sale in the year of a state move, or after it, can miss tax. **Recommended:** keep the simple
rule, and when there is a taxable gain in such a year, the row says "Your old state may tax this gain too; the plan doesn't count that. Moving states a year after the sale does." The gain above the exclusion is what's at stake, so most sales are unaffected.
The other way, a nonresident return with a credit in the new state, is a sizable tax feature for a rare case.

### The rest of the planner

| Area | What happens |
|---|---|
| Last-resort home draw | Works on whichever home is owned that year; off in a purchase year; nothing to draw while renting |
| Survivor | The move still happens at that age; exclusion and step-up as above |
| Historical, Monte Carlo, scenarios | The home's value already follows the path's prices. A typed sale price, a purchase price and the new loan are re-priced to the path in the move year, as Rent → Buy is |
| Verdict and room | Money freed by a planned sale counts as savings. "To keep your home" sentences concern only the last-resort draw |
| Bond reserve, bridge | Sized on the new home's running costs (`projectedExpense`), never on the purchase |
| Nest egg | Retirement's uses the home and loan of that year. A sale after retirement is not taken off the target, and the help says so |
| Guidance's housing answer | "Sell now and rent" drops the home moves; its own simple sale is unchanged |
| Sankey | "Home sale" in, with the loan paid off, selling costs and the new home out |
| Table, CSV, print | Home equity as today; CSV columns for the price, costs, loan paid off, taxable gain and purchase in a plan with a move; the report lists each move |

Each row carries the answer the owner asked for, from the run itself: "Sells for about $612,000. Less $49,000 selling costs and $88,000 still owed, $475,000 is left. The new home takes $110,000 (20% down and
closing costs); $365,000 goes into savings." In the page's chosen dollars, with a line for a taxable gain when there is one.

### Engine shape

One shared module, `src/shared/core/income/home-moves.js`: a run object built once (`null` with no active move, so today's statements run untouched and every existing plan keeps its doubles), holding the homes in
order with their schedules, and a year-top step before the MAGI passes that prices the year's sale and purchase, once. It writes `bal.home` and `bal.mortgage` there and nowhere in a pass, so it needs no
snapshot entry. The taxable gain and the net cash join `LUMP_OUT` as an asset's sale does. `housingForYear`, `projectedExpense`, `debtAt`, `mortgageResultAges` and the Sankey read the run object's home for the year.

## 4. Help and page text

Out of date with PR 1: `using/household.md` ("isn't possible"), `validation/state-tax.md`, `formulas-section/f-state-tax.md`. With PR 2: `using/housing.md` ("You can't model selling your home at a given age here"),
`strategies/home-equity.md` ("Try it", "It leaves out"), `f-loans-home.md`, `f-gains.md`, `other-assets.md`. The "Not modeled" lists gain part-year state returns (PR 1), and the old state's tax on a home, the partial
exclusion and mortgage insurance (PR 2). `questions.json` gets "What if we move to another state?" and "What if we sell the house and downsize?"; the search's `SAME` gets `downsize`, and `relocate` keeps `moving`.

## 5. Left out

Part-year state returns; a province move; renting out the old home; bridge loans; reverse mortgages; the partial section 121 exclusion; business use or rental years of a home; a community-property state's full step-up; moving costs (a one-time expense).

## 6. Found on the way

A property under Other assets sold by a Washington resident is taxed by Washington in the plan, though the row's own note says real estate is excluded. PR 2's exemption can cover it. Reported here, not fixed in PR 1.

## 7. For the owner

| # | Question | Recommended |
|---|---|---|
| 1 | Should Canada get the house move too? | Yes, as its own PR after the US one |
| 2 | Moving states first, then house? | Yes: it is smaller, and the house move builds on it |
| 3 | When the house is sold in or after the year of a state move, count the old state's tax on a taxable gain? | No: show a warning. Only gains above $250,000 / $500,000 are affected |

Settled here unless the owner objects: a list of home moves; the federal tax on the gain is included; the sale price is the plan's own value of the home unless one is typed; selling costs start at 8%; a home the savings can't pay for makes the plan Short.
