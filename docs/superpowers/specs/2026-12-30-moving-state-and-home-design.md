# Moving to another state, and moving house

Status: draft, 2026-12-30, revised the same day after an independent review. The owner approved it, with both recommended answers of section 7. Nothing is built. Written against `main` at `75c59cd`.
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

**Results.** The optimizer needs no change: the automatic plan and Optimize both hold conversions until after a move out of an income-tax state (measured in the plan's review and in a test: a California couple moving to Nevada at 63).
The conversion window must run past the move's age, and the help says so.

**Display.** The group's summary reads "Massachusetts, then Florida at 62". The treatment note under the results has a paragraph per state in the plan. The printed report's
"Resident state" lists the moves. The CSV has a "State" column in a plan with a move. No new chart mark.

**Old plans.** An empty list, or only rows without a state, changes nothing to the last bit: results and stored-plan fingerprint (that hash takes the
states lived in, and only when a move changes them). The Monte Carlo seed leaves the moves out altogether, so a plan runs the same market paths with and without a move and the difference in
its rate is the move's alone (the code review measured up to 4 points of pure path noise otherwise). The home moves do the same.

## 3. Moving house (PR 2, then PR 3)

### Inputs

A list in Housing, "+ Add a home move", shown for Own and Rent → Buy. A renter who will buy a first home uses Rent → Buy, as today. A list, not a
single move, because a downsize at 65 and a rental at 82 is an ordinary plan, and turning one stored move into a list later would mean migrating saves.

| Part | Field | Start value |
|---|---|---|
| When | Partner A's age | 65 |
| Sale | Sells for, today's dollars | blank: the plan's own value of the home then |
| | Selling costs, % (agents' commission, transfer tax, fees) | 7 |
| Then | Buy another / Rent | Buy |
| Buy | Price, today's dollars; follows home prices or stays in my budget (as Rent → Buy) | blank; follows |
| | Mortgage or cash; down payment %, rate %, length | mortgage; 20, the plan's mortgage rate, 30 |
| | Closing costs, % of the price (with cash too) | 3 |
| | Property tax, insurance, upkeep a year | blank |
| Rent | Monthly rent, today's dollars | blank |

- **7%:** sellers' guides give 6% to 10% with commission included, the upper end often counting repairs (searched 2026-12-30; trade sites, no primary source). Moving and repairs are left out here, so the start is below `home-equity.md`'s 8%, whose text is reworded to match.
- **No month.** A move happens at the start of its year. Rent → Buy and Other assets have a month; one can be added here later without changing a saved plan.
- **Rent growth** (`rentGrowth`) is hidden from owners today. It shows, and counts as one of the plan's assumptions, once a move ends in renting.
- **Later rows** sell the home the earlier row bought. After a move to renting there is nothing to sell, so the sale fields are hidden.
- **Unfinished:** a row without a price (buy), a rent, or one of the new home's yearly costs is not in the plan, and says what is missing. 0 is an answer for the rent and the costs.
- **US only:** "What you paid for your home, with improvements" (`homePaid`, blank) appears in Housing once a move sells the home owned today. Without it no tax on the gain is counted, and the row says so in amber.
- A second move in the same year, a move at or before the Rent → Buy purchase, and a move past the plan's end do nothing and say so.
- **A move at an age already passed does nothing** and says "Already moved? Enter your home as it is now above, and remove this." (A past Rent → Buy age buys now; copied here, that would sell the new home a second time.) A move at today's age happens at the plan's start, in a part year too.
- While the choice is Rent the list is hidden and ignored, by the engine, the seed and the fingerprint.
- Keeping the old home and buying another is not a home move: add the second one under Other assets.

### The sale

At the start of the move year, before that year's growth.

    price      = "Sells for" at that year's prices (it grows with the home's growth), or the untouched value
    costs      = price × selling costs %
    owed       = the mortgage balance at the end of the year before (today's balance in the plan's first year)
    drawn      = the untouched value − bal.home
    left over  = price − costs − owed − drawn

**Untouched value and drawn.** When savings run out the engine lowers `bal.home` itself. The run also keeps the value the home would have had without that, grown once a year at the year top (never inside a pass).
The price always starts from the untouched value; starting from `bal.home` would take the drawn part off twice. A $600,000 home with $200,000 drawn, 7% costs and no loan leaves 600 − 42 − 200 = $358,000.

### The purchase, and what reaches the plan

    net      = left over − down payment − closing costs        (no purchase: net = left over)
    cash     = net − taxable gain                              (US; the gain is below)
    cash > 0 : added to the brokerage account, all of it cost, before the year's growth
    cash < 0 : −cash is a one-time expense of the year

- **One step.** If the sale went to cash and the purchase to expenses, the year would sell stocks and draw a 401(k) for a down payment the sale had already covered.
- **The taxable gain comes off** because a gain in `LUMP_OUT` is itself money coming in (`flowTotal`). Example, a couple filing jointly: a home that cost $300,000 sells for $1,200,000 with 8% costs and no loan. The gain is
  $804,000, $304,000 of it taxable; $1,104,000 is left over. The next home costs $1,000,000 in cash and 3% closing, so net is $74,000. The year gets the $304,000 gain and a $230,000 expense, which is the $74,000. This example is a test.
  The Sankey and the table show the real items (sale, loan, costs, purchase), never the $230,000.
- **Before the year's growth:** one-time cash today arrives after it. For a car that is nothing; for $900,000 it would be a lost year of return.
- **Financing:** the loan starts with the year, at the row's rate and length, through Rent → Buy's own function (`buildDeferredMortgage`), with no extra principal. Not modeled: mortgage insurance under 20% down, and whether a bank would lend.

**Savings that don't cover it.** The engine sells and draws everything it can, with the tax that costs. The home just bought may not pay for its own purchase: the unpaid part of the purchase, `min(unpaid need, −net)` when net is below 0, is a shortfall, and the verdict is Short at
that age. Any other unpaid spending that year may draw on the home as in any year, so a plan that already lives on its home stays Tight. The row says "Your savings fall $35,000 short of this home." The rule sits in `takeHomeEquity`, so all its callers follow it, both planners'.
Past-market and Monte Carlo runs re-price the purchase, so one that can't pay counts as a failure, as any unpaid spending does. Rent → Buy keeps its present behavior: changing it would move existing results.

### The years after

Property tax, insurance, upkeep, or rent switch to the row's from the move year, and grow at the plan's existing rates for each. The new home grows at the plan's home appreciation. In a plan that starts mid-year,
the sale and the purchase price both count growth from the plan's start, as the home does today (Rent → Buy counts whole years; mixing the two would put a like-for-like move about 2% apart).

### Tax on the gain (US)

    gain    = price − selling costs − what the home cost
    taxable = the gain above the exclusion, never below 0

- **Exclusion (IRC 121):** $250,000, or $500,000 on a joint return. Two single filers get $250,000 each on half the gain. A survivor who was married at the death keeps $500,000 for two years (121(b)(4)): the engine has no month of
  death, so the death year and the next. After that, and for an unmarried survivor, $250,000. The amounts are fixed by law, not indexed, and read through `figures(ctx)`.
- **The two-year test:** a home bought in the plan and sold the year after gets no exclusion; the partial one for work or health is not modeled. The home owned today is taken to pass.
- **Cost:** `homePaid`; for a home bought in the plan, its price. At a death, half of a couple's cost steps up to the value then, as a joint asset's does.
- **Taxable part:** a long-term gain on the owners' return (half each), so it is in MAGI (the ACA credit that year, IRMAA two years later) and in the 3.8% tax. The excluded part is in none of them.
- **State:** the state where the home stands taxes the gain, below.
- A loss is not deductible and counts as 0.

**Canada (PR 3):** no tax, as the principal residence exemption covers a home lived in throughout. No `homePaid`, no gain. A home sold less than a year after it was bought gets a warning (the flipping rule taxes a sale within 365 days). The first-time buyer credit and the FHSA payout belong to Rent → Buy only.
The province programs that read rent, property tax and the home's value read the new home's.

### Which state taxes the sale

The state where the home stands, as in law. Selling and changing states in one year is the ordinary relocation, and section 2's rule alone would miss the old state's tax: a Massachusetts couple who paid $300,000, sell for
$1,500,000 with 8% costs and move to Florida owe Massachusetts about $29,000.

- Each home has a state: the starting state for today's home, the state of its purchase year for a later one.
- When it is the state lived in that year, the gain goes through that state's return with everything else.
- When it isn't, the gain is left out of the new state's return and taxed on its own by the home's state. That leaves out two smaller things, and the help says so: other income pushing the gain into higher brackets there, and tax the new state adds on top of the old one's.
- This needs the home's gain as its own amount in all three branches of `taxFor`, since a state sees only total gains today. The same amount serves the two states that exempt a home: **Pennsylvania**, when the two-year test is met (REV-625),
  and **Washington**, always, whose tax leaves out real estate (its row's note, WAC 458-20-301), in each of its scheduled versions. Every other state's conformity to section 121 is checked while building PR 2.

### The rest of the planner

| Area | What happens |
|---|---|
| Last-resort home draw | Works on whichever home is owned that year, but never for that home's own purchase; nothing to draw while renting |
| Survivor | The move still happens at that age; exclusion and step-up as above |
| Historical, Monte Carlo, scenarios | The home's value already follows the path's prices. A typed sale price, a purchase price and the new loan are re-priced to the path in the move year, as Rent → Buy is |
| Verdict and room | Money freed by a planned sale counts as savings. "To keep your home" sentences concern only the last-resort draw |
| Bond reserve, bridge | Sized on the new home's running costs (`projectedExpense`), never on the purchase |
| Nest egg | Retirement's uses the home and loan of that year. A sale after retirement is not taken off the target, and the help says so |
| Guidance's housing answer | "Sell now and rent" drops the home moves; its own simple sale is unchanged |
| Sankey | "Home sale" in, with the loan paid off, selling costs and the new home out |
| Table, CSV, print | Home equity as today; CSV columns for the price, costs, loan paid off, taxable gain and purchase in a plan with a move; the report lists each move |

Each row carries the answer the owner asked for, from the run itself: "Sells for about $612,000. Less $43,000 selling costs and $88,000 still owed, $481,000 is left. The new home takes $110,000 (20% down and
closing costs); $371,000 goes into savings." In the page's chosen dollars, with a line for a taxable gain when there is one.

### Engine shape

One shared module, `src/shared/core/income/home-moves.js`, builds the homes in order with their schedules, or `null` with no active move, so today's statements run untouched and every existing plan keeps its doubles.

- **Two copies of the homes:** one at the plan's own prices, never changed, for `projectedExpense`, the reserve and the nest egg (which builds its own outside any run); one for the run, re-priced to the path in each move year.
- A year-top step before the MAGI passes prices the year's sale and purchase, once. It writes `bal.home`, `bal.mortgage` and the brokerage deposit there and nowhere in a pass, so it needs no snapshot entry.
- `mortgageResultAges` gives the payoff hint beside today's mortgage: "Paid off at the sale at 65" when a move ends it. Each row's own note gives its new loan's payoff.
- Also reading the home, and to be changed: `housingForYear`, `debtAt`, the Sankey, `contribution-draws.js` (a one-off year), `house-comparison.js`, `plan-basis-lines.js:82`, `render-group-summaries.js:102`, `render.js:293`, `rent-box.js:13`,
  `assumption-keys.js:30`, `estimates.js:90`, `print-report.js`, and Canada's `homeAssessed` (the untouched value) and `homeBuyer`.

## 4. Help and page text

Out of date with PR 1: `using/household.md` ("isn't possible"), `validation/state-tax.md`, `formulas-section/f-state-tax.md`. With PR 2: `using/housing.md` ("You can't model selling your home at a given age here"),
`strategies/home-equity.md` ("Try it", "It leaves out"), `f-loans-home.md`, `f-gains.md`, `other-assets.md`. The "Not modeled" lists gain part-year state returns (PR 1), and the partial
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

Settled here unless the owner objects: a list of home moves; the federal tax on the gain is included; the sale price is the plan's own value of the home unless one is typed; the state where the home stands taxes it; selling costs start at 7%; moves happen at the start of a year; a home the savings can't pay for makes the plan Short.
