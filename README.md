# Outlast

Offline, single-file retirement projection tools for a couple or a single person, whether you are retiring early
(FIRE: Financial Independence, Retire Early) or at the usual age, one for the US and one for Canada. Each runs entirely in the browser: no server, no account, no
network, and nothing leaves your device.

The planners show projections from the assumptions you enter. They are planning estimates, not financial, tax or
investment advice; the "Limitations & disclaimer" section in each planner lists what is and isn't modeled. The planners were written by an AI
(Claude) at one person's direction; the help page "How far can you trust the numbers?" says what has been checked.

MIT licensed, see [LICENSE](LICENSE).

## Running it

The latest `main` is hosted at https://amacgrog.github.io/Fire-Planner/ (published by CI). To build your own copy:

```bash
npm ci
npm run build
```

`npm run build` writes `dist/Planner_US.html`, `dist/Planner_Canada.html`, the help pages, `dist/Help.html`, and a landing page,
`dist/index.html`. Open any of them in a browser; each is one self-contained file. Keep the help pages beside the planner so its Help links work. `npm run dev` rebuilds on every save.

Your inputs autosave to the browser's local storage, per site or file location, so the hosted page and a local copy
keep separate data; use scenario export and import to move a plan between copies.

## Features (both planners)

**Household and timeline**
- Couple or single person, each partner with their own age, income, retirement age and planning horizon. Ages are whole years
  (a typed 54.5 is 55), except the retirement age, which may fall partway through a year (60.5); a job, an income, an expense, a
  loan or a home purchase starts or ends partway through a year with its month picker. The year a partial retirement falls in counts
  as a working year: at 60.5 the first retired year is the one at 61, which the bond reserve, the FIRE number (loan payments
  included), the US IRMAA appeal and the key-years table's retirement row are based on.
- A plan start month (optional, US V223 / Canada V105): the month your balances are as of. With one set, this calendar year
  covers only the months left (November: two months of pay, spending, benefits, loan payments and growth), one-time items and
  the RMD stay whole, and the FI number still reads a whole year. Income already paid this year before the start (US W-2 box 1,
  Canada T4 box 14, or other taxable income, including retirement-account (RRSP/RRIF) withdrawals and conversions already
  taken this year) counts on this year's tax return but not in cash, with its tax withheld unless you untick the box; Social
  Security / CPP-OAS and pensions already collected (begun before this year) are on the return too, each with a "Tax withheld"
  box. The cash-flow chart and the diagram label the first year with its months ("2026 (Nov–Dec)") and the CSV adds a Months
  column. "Not set / January" means a whole year, as before.
- A defined-benefit pension for each partner; a couple picks whose pension is paid (None / A only / B only / Both), and for a
  single person those buttons are hidden and the entered pension is always paid.
- Lists you add to as needed: income streams, recurring and one-time expenses, one-time income, spending changes
  by age, extra loans and children. Every row of the lists but children takes an optional name (shown in the row header).
  A loan is either fixed-term (amortized from its original principal and term) or a credit card or line of credit: a balance
  and APR paid each month at the larger of the payment you choose and the card's minimum (a percent of the balance with a
  dollar floor), with the payoff time and total interest shown on the row, and a warning when the payment does not cover the
  interest. A fixed-term loan can start at a later age (a car or boat bought on credit): it borrows its principal in today's
  dollars that year, the money arriving as cash (shown as "Borrowed"), and pays it off over its term from then on; a loan
  due to start after a partner's death (survivor modeling) never starts. Such a loan takes an optional start month (US V225 /
  Canada V107): from July it pays half a year's payments in its start year, and its last payment falls in June. Every fixed-term
  row shows when it is paid off ("Paid off Jun 2031 (age 53)", at an asset's sale, or still owed at the end of the
  projection), and a card's payoff line names its month and age too.
- Housing: own (with a mortgage and optional extra payments), rent, or rent then buy (a future purchase at the home's
  market price or within a budget in today's dollars); property tax and insurance tracked separately. A purchase takes an
  optional buy month (US V225 / Canada V107): rent stops and the mortgage, property tax and upkeep start that month (the price
  stays the start of the buy year's). The mortgage hints name the payoff month and year ("Paid off Oct 2049 (age 57)",
  "Mortgage starts Jul 2031 (age 40); paid off Jun 2061 (age 70)").
- Pre- and post-retirement healthcare premiums, optional long-term-care costs, and medical inflation above CPI.
- An Other assets list (property or vehicles): each owned now or bought at a Partner A age, with growth above inflation, depreciation and a yearly carrying cost, and then sold at an age or kept, each in a month you can pick. A property can have buying and selling costs (US V342, Canada V197), and a button adds a mortgage tied to it. A property's gain over what was paid is a long-term capital gain on the owner's return in the sale year (a vehicle's sale is not taxed). The purchase is paid in cash or with a loan from Other loans (the loan then starts and ends with the asset). In the Canada planner half of the gain is income, a spouse who inherits keeps the original cost, and a property still held at the last death is taxed in the after-tax estate. The value counts in net assets and the end value, apart from your investments, and shows in the table, the CSV, the print report, and the Sankey and cash-flow charts. A plan with no asset is unchanged.
- Optional start and end months on income streams (both planners) and income changes (V224 / V106): "Start month" and "End
  month" refine the start and end ages, so a side income can run April to October or a raise start in September. Blank is the whole
  year. The months move pay and income only: an income change's employer health plan, Medicare and IRMAA appeal still follow whole ages
  (an Unemployed change starting in December drops the employer plan for that whole year), and unemployment benefits are paid from the
  start month at 52 weeks a year, with weeks past December paid the next year. With a plan start month set, the months compose with it.

**Investments and withdrawals**
- Separate return assumptions for stocks, bonds and cash; dividends and interest taxed yearly; cost basis tracked on
  the taxable account.
- A bond reserve sized in years of expenses (loan payments included, a home purchase's cash left out), built before retirement and refilled after it (while somebody still works, the historical, Monte Carlo and bonds-first scenario views buy bonds only in the years set for buying them, plus the last working year's top-up when you buy from now, as the main projection does, since US V313 / Canada V167; a new plan (Canada since V196) starts with 4 years of expenses in bonds, moved to stocks over 5 years after retirement, spent first when stocks are 10% below their peak, and capped at 20% of savings; a saved plan keeps its own settings, and a plan saved before these defaults gets a one-time note above Retirement bonds offering them: Use the new defaults changes only the settings still at the old values, Keep mine dismisses it (US)). US: the "Move the bonds to stocks over (years)" setting (0-15; 0 holds the reserve for life) shrinks the reserve evenly to nothing after it is complete, with no tax. When the cap binds, the dashboard's bonds tile shows what the reserve holds once you retire (the capped amount) and its line says how much is built before retirement; the part above the cap moves to stocks at retirement. Its start choice (build or held)
  sits under its label, so both buttons stay inside the form on a phone.
- The bond reserve can start held (opt-in): the balances you enter already include the bonds, with nothing sold and no tax, and the reserve is in bonds from the first year, so a crash in the first retired years falls on the stocks only. The default builds it from stocks over the years before retirement; US: a plan that retires this year instead buys its whole reserve on day one inside the traditional and Roth accounts (a swap, no tax), never by selling brokerage stocks, and says so. Because that reserve is held from day one for life, the main projection comes out a little lower than before for such a plan.
- Canada (V153): the bond reserve takes the US planner's settings, an earlier plan keeps the settings it had, and since V196 a new plan starts with the US planner's shape, four years moved to stocks over five, a 10% trigger and a 20% cap (before: five years held for life): sized on full expenses or on expenses less CPP, OAS and pensions; capped at a share of your savings once everyone has retired and the reserve is complete; moved to stocks over a number of years; spent first only when stocks are a chosen percentage below their peak; split between the RRSP and the TFSA; bought before retirement or from now; and a slider per kind of account for the bonds you already own. A plan that retires this year still builds its reserve over its first retired years, and there is no bridge reserve: an RRSP has no early-withdrawal penalty.
- Canada (V154): choose whether the RRSP or the non-registered account pays first, and an income where RRSP draws stop (the basic personal amount, where the age amount shrinks, where OAS recovery starts, or a bracket's top). A Plan optimizer card searches, age by age, for the order, the line and the RRSP meltdown that leave the most after-tax estate, or that do best over every historical start year; Apply stores the plan and Undo takes it back. The default order is unchanged. A fix with it: where a benefit starts or stops in a step, a withdrawal could raise more than the year needed and the rest was lost; it is now kept as cash. Since V204 the search takes about half the time for a couple with pension splitting on.
- Canada (V155): a card compares every CPP start age (60 to 70) with every OAS start age (65 to 70) for each partner, shows what each pair leaves after tax, and applies the best with one press. It needs the amounts entered at 65, which is now how a new plan starts; a saved plan keeps its amounts as typed. Two what-ifs, off by default: cut CPP and OAS by a percentage from a year on, and raise or lower every federal tax rate from a year on. Income tax and payroll contributions are checked against the worked examples in the CRA's 2026 payroll guides for Ontario, Alberta and Nova Scotia (yearly tax within 50 cents, the guides' own rounding); the check added Alberta's supplemental tax credit, which lowers tax for a household there with large credits (long-term care, for example). After a death, the deceased's CPP entered at 65 now counts as entered, instead of being raised or lowered for the start age the deceased had chosen.
- Canada (V190): with guardrails on, the plan optimizer and the start-age card no longer trade the after-tax estate for more spending: they pick the largest estate among the choices that spend at least as much as today's. Both cards now say everything that changes, a smaller estate or less spending included.
- Canada (V191): money left over in a year of retirement, such as part of a RRIF minimum, goes to the TFSA while there is room, no longer straight to the non-registered account. An RRSP meltdown fills the TFSA, then pays for the year's spending and tax, so investments are no longer sold and bought back. Ontario's tax brackets at $150,000 and $220,000 no longer rise with prices. Plans with a surplus in retirement, a meltdown or high Ontario incomes get new results.
- Canada (V194): four rules corrected from the provinces' own laws. New Brunswick's yearly LIF maximum is read at the right age (it allowed about $410 a year too much on $300,000 at 65); Newfoundland and Labrador's Income Supplement no longer rises with prices, and its low-income tax reduction for 2026 is $842, not $997; and Saskatchewan's low-income credit no longer counts a single parent's first child twice, and counts children until 19.
- Canada (V192): four rules corrected from official pages. In Quebec, a survivor's pension now combines with one's own QPP pension by Quebec's own rule instead of the CPP's (up to about $4,000 a year either way), and credits one spouse has no tax for go to the other (up to about $2,650 a year less tax). Ontario's health premium no longer rises with prices. Prince Edward Island's low-income reduction starts to shrink at $23,000, not $22,650. Plans in those provinces get new results.
- Canada (V156): after a death, the survivor gets their own CPP plus the CPP survivor's pension by the CPP Act's own formula (60% of the late partner's amount at 65, or a flat amount plus 37.5% before the survivor is 65, less an offset for their own pension, up to the CPP maximum). It replaces keeping the larger of the two pensions, so a plan with a death modeled gets new results. From V165 the QPP has its own flat amounts and maximums (V189: the flat amounts under 65 corrected, up to $126 a year more).
- Canada (V157): a single person who is already widowed can enter their late spouse's CPP at 65 and gets the CPP survivor's pension from the start of the plan, counted by the start-age card, and the Allowance for the Survivor from 60 to 64 when their income is low enough.
- Canada (V161): a spousal RRSP (a share of one partner's contributions paid into the other's account, with the three-year rule on early withdrawals) and an RESP for each child: yearly contributions, the 20% federal grant with its catch-up and limits, and four years of payments during the studies.
- Canada (V159): locked-in accounts (LIRA and LIF) for each partner: nothing before the start age, then between the RRIF minimum and the yearly maximum of the pension law you pick, with the share that law lets you unlock once (V165: each province's own limits). The timeline table and the CSV show the locked-in part.
- A pension that pays a survivor (US V307 / Canada V157): under Survivor planning, the share of each partner's pension that goes on to the other after a modeled death (0, the default, stops it).
- Canada (V158): fixes from a review of V151 to V156. The home buyers' amount goes to the partner with the higher income once the year's withdrawals are counted, so a couple with unequal RRSPs no longer loses it. With a yearly plan applied, the Meltdown optimizer and the RRSP question say that the plan already sets the meltdown. In a part first year whose benefits change after the withdrawals, the cash-flow chart and the bond reserve add up. A couple whose RRSP meltdowns end at the same income claims for a child on one return all year. The report and summaries describe the draw order as it is used, and out-of-range numbers are corrected in the box.
- US: the retirement bond reserve can be sized on expenses less Social Security and pensions ("Size the bonds on": each reserve year is that year's spending less the benefits the plan pays, never below 0; a survivor's benefit after a death) and capped at a share of your investable savings from retirement on ("Cap the bonds at", 0-50%, excess to stocks with no tax). Net sizing is off by default (the reserve is sized on full expenses; the cap starts at 20% in a new plan; 0 sets no cap), the readout says when the reserve is capped or not needed at retirement, the printed report lists them when set, and under net sizing the "When to claim Social Security" card notes that each claiming age is run with its own net reserve.
- US: a slider sets how much of the retirement bond reserve sits in traditional accounts and how much in Roth (default all traditional first, as before). It applies to the held reserve, the build before retirement and each refill; when the accounts cannot hold the share, a line under the slider says what the reserve held at retirement.
- US: a "Bonds you own now" group of three sliders (traditional, Roth, brokerage: the share of each balance already in bonds) for a plan that builds its reserve. Owned bonds count as bonds from day one and are part of the balances entered; the rest is bought before retirement, or on day one inside the retirement accounts if you retire now. Brokerage bonds fill the bridge first, owned bonds above the reserve (its size in today's dollars) are counted as stocks (a line under the slider says how much), and each slider shows its dollars and years of your reserve. Hidden with the held start or with no reserve and no bridge. An optimizer plan applied before V239 still shows as current, but its run moved with these changes: re-optimize it.
- US: when a plan that retires later buys its reserve ("Build it up"): "Start buying the bonds" before retirement (the default, as before) or now, and "Buy over" a number of years (0, the default, is the reserve's length). Now buys from this year up to the reserve's size in the prices of the year the buying ends (so it is full then), lets the bonds grow with the bond return with nothing bought or sold, and tops them up to the full reserve in the last working year only if they fell short (bonds that earned less than inflation, or, in the historical and Monte Carlo views, bonds a working year spent); bonds that earned more start retirement above the reserve, and the excess goes back to stocks at retirement (a brokerage bridge's excess stays in bonds until 59½). A window longer than the years before retirement buys over those years. Bonds bought early earn the bond return instead of the stock return, and brokerage purchases are taxed sales in working years. Hidden with the held start, for a plan that retires this year and with no reserve and no bridge.
- US: an optional "Spend bonds first when stocks are down (%)" setting (0-50; a new plan starts at 10, and 0 uses any year stocks fall) makes the history and Monte Carlo bucket strategy (and a market scenario in the bonds-first order) call a market down when stocks, after inflation, ended last year more than that far below their peak since the plan began (judged on last year's close), instead of any year stocks fall: cash and bonds are spent first, and the reserve is not refilled from stocks until they are back within that distance of their peak. The main projection is not affected.
- US: a separate bridge bond reserve ("Bridge bonds (brokerage)", years of expenses, off by default) held only in the brokerage account for the years before 59 and a half. It is placed or bought once (a held plan relabels the brokerage account and the spare cash above your cash reserve; a build plan sells brokerage stocks, which can realize a gain; a plan that retires this year fills it from brokerage bonds you own and spare cash only, never by a sale), spent first in a down year, topped up only by a surplus, and moved back to stocks with no tax the first year every living partner is 59 and a half. A line under the field says how far short it is. The main bond field is now labeled "Retirement bonds" and its funded-years figure counts the retirement reserve alone. A bridge of more than 15 years is flagged among the unusual assumptions.
- A default withdrawal order (taxable, tax-deferred, tax-free, cash, bond reserve, home equity last), with an
  optional proportional mode that draws taxable and tax-deferred together.
- Optional Guyton-Klinger guardrails that adjust spending when the withdrawal rate drifts.
- Optional survivor modeling: one partner dies at a chosen age, with the survivor's benefits, taxes and spending
  following from that. Other loans are paid off in the year of the death and owe nothing after it (the mortgage
  runs on).

**Results and analysis**
- An Undo control in the top bar, with a menu of the last 50 changes: the button undoes the newest, a click on a listed change undoes
  it and every newer one, and Redo (Ctrl+Y, Ctrl+Shift+Z, Cmd+Shift+Z) brings back what was undone until you make a new change. Ctrl+Z (Cmd+Z) undoes too.
  A field edit (named with its old and new value), a button group and a whole setup-wizard run are each one undoable change too, and so is a change made by
  the in-page assistant tool (`update_fire_assumptions`): one change named "Assistant changed: …".
  List rows (adding one, each box, the row name, removing one), the plan start inputs, the survivor start-age selects, the withdrawal-rate
  boxes, the goal chips and a confirmed estimate or dismissed warning are undoable too, each with its own name.
  The nine big actions (removing a list row, Keep on a move preview, Start over, loading a scenario, the benefit-cut and federal-rate buttons,
  applying claiming ages, applying or clearing a plan) are recorded with their own names. The history
  lives in memory until you reload the page.
- A Market scenario card: design one or more crashes (depth, timing, how much comes back and how fast, with presets from
  real episodes, from the Great Depression with its 1937 second fall to 2022, that can also set the drop and recovery), an
  inflation spell with no crash (inflation, bond and optional stock returns for a run of years from an age, with presets like
  1966–81 and 2021–23; spending and benefits entered in today's dollars rise with it, and so do pay, rent, property tax and insurance), or
  replay real market history from a chosen year and age, preview it against your plan, then run the whole planner inside it,
  optimizers included, and revert with one click.
- A plan verdict card at the top of the results (Comfortable, Tight or Short) with a plain sentence: how long your money
  lasts and, for a Comfortable plan, how much more a year you could spend and stay Comfortable, then the most it lasts with (for the others, the room
  or the cut), in today's dollars (with guardrails on, how deep they cut instead); a line under it says how the plan fared in historical markets, or names the market scenario
  that is on. The word is judged on both: when the average market alone would read Comfortable but history does not, the
  sentence says so and how many historical starting years ran out, and the status bar reads "Tight (history)". For a
  home owner it gives the room with and without spending the home, and when the plan lasts only by spending the home it leads with the age
  the savings run out and says how much less to spend to keep the home, instead of offering room (the age is on the "Investments run out at" tile, the report and the scenario comparison too), and the word is Tight at best. For a
  couple the sentence's ages name the partner whose life expectancy ends the plan ("lasts through B's age 100"), and so do the moves and goal answers. Hover or tap the room figure (or, when the money runs out, the cut figure) for a gauge of your spending against the most the plan supports (not shown
  with guardrails or spending changes by age). Running out at the last age of the plan reads "runs out during the plan's last year". The pinned plan status bar shows the verdict too. A loan or card balance still
  owed at the end of the plan makes the word Tight at best, and the sentence names it ("But $2.4K (today's dollars) of debt is
  still owed at age 100"); the moves card then says to raise its payment, since no move tested there clears a debt. A card
  with a 0% minimum, a $0 floor and no payment is read as a 1% minimum. When the money runs out while somebody still works, the sentence
  says so. When the word is Short but most past starting years lasted, the history line says those runs use real market returns, not
  the one the plan assumes. When you pay into retirement accounts and draw on them in the same years, because pay doesn't cover both, a line
  gives the ages and, in the US, the early-withdrawal penalties it costs. While you work, a line gives what a year leaves over, which the plan
  invests, or how much more than your pay it costs (said instead of the line before, which then keeps only the penalties).
- Headline tiles: assets at retirement and how long the portfolio lasts, side by side, with colour only on a figure that carries a status (green when the money
  lasts, red when it runs out). On a wide screen the plan status bar appears, pinned over the results, once the verdict card
  has scrolled out of view; on a phone it is always pinned.
- Under More results, the FIRE number (the rule-of-thumb nest egg, at a withdrawal rate you set) and the FI number for today's lifestyle are the year's ongoing costs over the withdrawal rate
  plus the mortgage and loans still owed (a payment that ends is not multiplied by 25), in the dollar view you choose. Income
  taxes, Social Security and pensions are not in them: the plan verdict is the full test.
- Balances in today's dollars (tiles, chart, year table, CSV, printed report, scenario comparison) use the prices at the end of the year they
  are for; yearly amounts such as spending and tax use that year's prices.
- A line under the everyday spending says what a retired year costs in all, with housing, health and loans, before tax.
- A box that cannot use what you typed (a 360-year loan, a Social Security start age of 50, an empty age, words in a dollar box) keeps its last value and says so under
  the box; the numbers in an imported or saved plan get the same checks, and a note lists each one that was changed.
- Dollar boxes read what you type or paste: `$120,000.00`, `120k` and `1.5m` all work, and clicking or tapping a box selects the amount, so typing
  replaces it.
- A year-by-year table (narrow age columns; the age stays in view as you scroll sideways, and a fade marks columns off the right edge; amounts are always in full, such as $10,731,204) and chart, in today's or future dollars, with CSV export and a printable report. The CSV (in the dollar
  view on screen) has every year's income by source, withdrawals by account, conversions, spending by category, taxes,
  contributions and balances, and in the US each partner's IRA, 401(k), Roth IRA and Roth 401(k); the report adds a
  year-by-year cash-flow table, lifetime taxes and today's balances.
- Chart views: your plan beside retiring 1 or 3 years later and earlier (named in the key and, on a wide screen, at the lines' ends;
  solid, dashed and dotted, so they differ without color; the dashed upright lines mark each partner's retirement, or "Both retire", and, when the home pays after the savings,
  "Savings run out", or in Canada "Available savings run out" while money is still locked in), a 0–7% real return sweep, a historical backtest over 1928–2025 S&P
  500, Treasury and CPI data, and a Monte Carlo view built from 5-year blocks of the same history; the home's value
  follows each run's inflation. Under both success rates: the rate had stocks returned 1, 2 or 3 points less every year.
- For a couple, the chart's ±1 yr / ±3 yrs comparison can move both retirement dates or, with Fix one partner, only one partner's the full 1 or 3 years either way, also when both retire at the same age.
- A Cash flow chart view (money in by source, stacked, against spending and taxes each year) in three styles: Bars + lines,
  In / out and Simple; the chosen style is remembered between visits. In / out splits spending into housing, healthcare, loans,
  everyday spending and other expenses; the tooltip lists them (and each loan and expense) in In / out and Bars + lines. Both planners.
- The main chart opens full screen. There, Key and Notes buttons show or hide the color key and the notes (on a phone the notes start
  hidden), and a double-tap on the chart hides everything but the title row; another brings it back. On a touch screen a
  chart's values show while your finger is on it, at the side away from your finger, with the touched Cash flow bar outlined (a mouse outlines the bar it is on too).
- A cash-flow diagram for any single year, in five columns: each source (named list rows by their name), its group (earned income, other inflows, retirement income, from savings, any shortfall), the year's total, then the groups out (taxes, essentials, everyday spending, extra & one-time, savings) and each use. Hover or tap a band for its amount and share of the year. A full-screen button opens the diagram over the whole window; on a phone the card shows a "View full screen" button, and full screen shows money in above money out when the phone is upright and all five columns (scrolling sideways) when it is turned.
- Goals that no longer fit are not offered: the retirement age once everyone has retired (without pay, the chart then shows the plan alone), and cover before Medicare once everyone is 65.
- Goal answers under the verdict: one short answer per goal you pick (the retirement ages the plan lasts from and is
  Comfortable from, how much you can spend, whether Roth conversions or the RRSP meltdown pay, the ACA years the cliff plan
  steers in the US, owning against renting, a death in the couple, what you leave behind), each with a link to the setting or
  card behind it. Owning is compared only with a rent you entered, and renting only with a home you entered; otherwise the answer asks for it.
- On a Tight or Short projection, up to four tested moves (retire later, for a partner still working; spend less; turn on a
  feature such as conversions, the withdrawal order, the meltdown, pension splitting or guardrails), fixing moves first, each
  with its measured result and a Try button that previews the change with Keep and Revert.
- Named scenarios with a comparison table and overlay chart, plus JSON export and import. On a first visit an imported plan opens at once,
  with Undo; on a page with a plan it joins the scenario list, with a button to open it. A file that is not a plan says so.

**Ease of use**
- A first visit starts blank, with a short welcome: enter your numbers, see an example, or import a saved plan. No result shows until every needed
  answer is in; until then the page lists what is missing, each with a link to its box (on a phone the Edit inputs tiles count them too) and, where it fits, "None" or a sourced typical amount
  (US: insurance before 65 and Medicare). Nothing is filled in for you without saying so, and a half-finished plan is saved in the browser and picked up again.
- "See an example" shows a made-up household with its results (US: the one on the landing page). Your own plan and its undo history are kept aside while you look.
- Under the verdict of a new plan: what you left out for now (a pension, an employer match), with Add and None, and a list of the assumptions the planner chose,
  each with a link to change it. In Canada a left-out pension is also noted in the printed report and the CSV, since GIS may then show too high.
- On a plan saved before this, while any of the example's numbers are left in it, a line under the verdict names them, with "Enter yours" and "They are right".
- A guided setup in six steps (you and your pay, what you have saved, what you put away each year, your home, income and costs later, then "What are you trying to decide?", where the goals you tick turn on the matching feature and choose what the guidance card asks about first), with the named steps, what each still misses, the close button and Back / Next always in view (on a phone the back gesture goes back a step), the employer match shown in dollars with a warning when it reads like a share of the contribution, yearly spending, home insurance and upkeep shown per month with a warning when the spending looks like one month's, no retirement age or yearly saving asked of anyone without pay, a field search, short field descriptions with info bubbles, and summaries on collapsed
  sections. The inputs are in eleven sections, each a name on a rail down the left edge: Profile, Timeline, Income, Spending,
  Housing, Assets, Markets, Benefits, Strategy, Survivor and Scenarios (hover or focus one for a line on
  what each of its groups is set to). A click opens that section in a panel docked beside the results, one section at a
  time; a rail item that holds a single group opens it, and one with nothing to show is left out (Survivor, for a single person). The × in the panel's header, a second click on the open name or
  Ctrl+B (Cmd+B on a Mac) closes the panel, so the results take the full width; the open section, or that the panel is
  closed, is remembered in this browser. The search box in the panel finds a field in any section, and a link to a field
  (the review walk, a goal answer, a warning) opens its section. When a change that shows the Undo toast (Keep or a claiming Apply, for example; the plan optimizer's plain Apply writes only the stored plan, so it names none) touched
  a field in a section that is not on screen, the toast names the section ("Changed in Strategy."). On a phone the results are the first screen: a fixed "Edit inputs"
  button opens a grid of eleven tiles, one per section, a tile opens that section's screen, "‹ All sections" or the phone's back gesture
  returns to the grid, and a bar at the bottom of each section has Previous and Next (the neighbouring sections) with Results between
  them; Results and the back gesture return to the top of the results. The verdict comes first, its word large and in its
  colour, with two figures under it on the same sheet (what you have at retirement, how long it lasts); on a phone the status bar shows only once the verdict has
  scrolled away. The phone's top bar is one row: the title, Undo and a ⋯ menu that holds Get started, Light/Dark, the dollar view
  (real or future dollars), Print report, Export CSV, See an example and Start over. On a phone the goals are picked in a pop-up from "Goals ✎" above
  their answers, and each answer is one line until tapped. Beside "Edit inputs" an "Explore" button opens a grid of tiles:
  Goals (the goals pop-up), Fill these in next, and each result card (the tool cards, the scenario comparison and overlay,
  the timeline table), each of which opens that card alone on a screen of its own, scrollable, with "‹ Explore" at the top
  (the back gesture works too); a dimmed tile says when its card shows, and a card hidden on the Layout list still has its tile (opening it there does not show it again on the dashboard). "Fill these in next" is one line ("Fill in next (23 of 47) ▾ · Review →"); a tap on it opens the list. The two
  headline figures sit side by side, each a short name and its figure; a tap on a tile shows its detail
  (the full name and what the figure is of) in a row right under them. The chart's color key folds behind "Key"
  (remembered in this browser), with the full-screen and pin buttons at the right. The chart's views stay one row; at every width its other
  options (the comparison, log scale, the style, the x-axis) fold behind "Chart options", its subtitle is one line until tapped,
  and the plot uses the card's width. Each dashboard banner (the verdict, the moves, the goal answers, "Fill these in next",
  "Worth a second look") folds to its headline with the arrow in its corner, remembered in this browser; on a phone the goal
  answers and "Fill these in next" have no corner arrow (each answer is one line, and the "Fill in next" line opens on a tap).
  "None in the ones left blank" skips a box whose entry was refused, and a button offers the usual start age for Social Security (67), CPP and OAS (65).
- Hints under the boxes where a month and a year are easily mixed up: yearly pay and spending shown per month, and a warning when a monthly
  Social Security, CPP, QPP or OAS amount is more than the program can pay.
- The results below the tiles: the analysis cards (the bracket search, Market scenario, the Cash flow diagram and Methodology, plus, in the US, When to claim Social
  Security and the plan optimizer) sit as small tiles on one tools shelf, each with a short state line, under the retirement timeline table.
  Opening a tile draws that tool full width right below the shelf, and closing it puts the tile back; a tile that opens or closes out of
  view is scrolled into view. On a phone there is no shelf: the tools are on Explore, a tool opened from its tile shows alone on a
  screen of its own (the "Edit inputs" and "Explore" buttons stay at the bottom), and going back (or closing it) returns to Explore. A tool pinned there
  stays on the dashboard; unpinning it takes it off. With two or more cards pinned, ↑ and ↓ beside each pin reorder them. A link to a card (a goal answer, the disclaimer link, "see the bad ones", or "see them on the chart" when none failed) takes you to what it names, landing
  below the bars that stay at the top of the page: a goal answer's link opens and flashes the card, the disclaimer link flashes the
  limitations note, and the history line's link switches to the historical view.
- A Layout item, last on the rail (the twelfth; not on a phone), lists every result card. Each can be shown or hidden (the main chart and Methodology always
  show), pinned to the top, and moved up or down. The results can be
  laid out as your own dashboard in one, two or three columns ("1 column", "2 columns", "3 columns" arrange the cards at once; two columns need
  results at least 880 px wide, three 1,350 px, and with fewer the arrangement is kept for later). Clicking Up or
  Down again at the same spot keeps moving the same card. In the US, the plan optimizer's row says so when it is hidden while a plan is applied
  (the card holds the Clear button). An open card carries a pin in its header too. "Reset layout" puts everything back. Ctrl+B reopens the
  Layout list when it was the last thing open. The layout is remembered in this browser and is not part of the plan: Ctrl+Z undoes plan edits, never a layout change,
  and a layout change does not end the example plan.
- On a computer the cards are moved and sized on the page itself: drag a card by the grip in its header (or press the arrow keys on it) above or
  below another card, into a column, or onto the left or right side of a full-width card to put the two side by side; drag its left or right
  edge to set how many columns it takes, and a chart's bottom edge to set its height (double-click for the standard height). An opened tool dragged
  onto the page stays there, open or closed, until it is dragged back to the tools. Esc cancels a drag. Not on a phone.
- Markers for fields that are still missing, left out or a typical amount (or, on an older plan, at the example's values), and a warning for modeling assumptions outside a realistic range.
- Plain statements of what the projection takes on trust: one line on the wizard's first step and a "Before you rely on this" note
  in the methodology card (you spend and save what you entered and owe nothing you left out), an "Assumptions: what stays
  fixed" section (one rate per holding, the bond reserve, contributions, no rebalancing, and a glide path only through the setting that moves the bonds to stocks, the guardrail rule),
  spending help in the wizard, the spending bubble and the guidance card (12 months of actual spending, irregular costs, cards paid in
  full), and return and inflation bubbles that point to the Market scenario card and the Historical and Monte Carlo views.
  The landing page and a blank planner's first screen say what was checked and how close it came, with a link for each country to the help's trust page. That page names the
  outside programs, lists some mistakes that checking found and that were fixed, says how the planner is kept up and what is still open, and gives the dates of the last update and of the most recent check.
  The landing page and the methodology card say where to report a mistake; the card also names the version and the date of its code.
  The last line of the verdict says what the figures were checked against and what is only an estimate, and links to the help page
  "How far can you trust the numbers?". The methodology card's "How this was checked" section gives the results of the comparisons with
  outside tax programs, official documents and other planners, and the limits (an AI wrote the planner and ran the checks, and no tax
  professional has reviewed it). Each country has its own text.
- A guidance card under the verdict: pick your goals (when you can retire, how much you can spend, Roth conversions or the
  RRSP meltdown, health cover before Medicare in the US, the house, a survivor, what you leave behind) and it lists the
  fields still at their example values that matter most for them, each with about how far a realistic error in it moves your
  spending room (or why it matters, for the tax-state or province choice and the US Roth basis). Basics still at their
  example value (ages, retirement ages, income, spending, balances) come first, marked "Still the example value: enter
  yours." The rest are under
  "Everything else". Goals only filter the list, never change the plan, and are saved with it. "Review →" walks the ranked
  list one field at a time; "Next →" confirms the field and moves on.
- Results wait for a pause in the input: a dragged slider redraws once it is still for 150 ms, a typed number 400 ms
  after the last keystroke (at once on Enter, Tab or releasing the slider), so typing 120000 does not redraw per digit.
- Light and dark mode (the browser's own checkboxes, menus and scrollbars follow it; a report printed from dark mode is still on white), a mobile layout (the dashboard, with an "Edit inputs" button that opens the section grid and an "Explore" button beside it that opens the goals, the tools and the other result cards), no Chrome password/card bar over the keyboard on Android, and keyboard and screen-reader support.
- Help (US V303 / Canada V147): one offline file, `Help.html`, beside the planners, opened from the top bar, from each input
  section, from the limitations note and from the landing page. It explains every feature and input, has a page for each strategy with the planner's own example, a
  glossary, every formula set with real fractions and brackets, with worked examples (Canada's own section since V162: the RRSP meltdown, pension splitting, CPP and OAS
  start ages, the draw order, locked-in money, and its tax, benefit and account formulas), the sources, the document, page and date behind every yearly amount (since US V311 / Canada V165), the amounts of 2027 that no government has published yet and the planner estimates from published rules, marked as needing checking (since US V312 / Canada V166), what has been checked and what has not. It opens with popular questions, has a search that
  takes a question in everyday words, and works on a phone.
- In-page MCP tools (`read_fire_projection`, `update_fire_assumptions`) for reading and changing the projection
  programmatically.

## US planner

**Taxes**
- For high incomes (US): the alternative minimum tax and the limit on itemized deductions in the top bracket.
- Federal brackets for every filing status (joint, single, head of household, surviving spouse), with an optional
  "marry later" age.
- A federal income-tax rate what-if: every bracket rate scaled by a percent (-50% to +50%) from a calendar year on, the
  brackets' income ranges unchanged, with a box (ticked by default) that scales the 15% and 20% capital-gains and
  qualified-dividend rates too; a "Rates rise 20% from 2030" button applies a plain stress test, and with a change on reads
  "Remove the rate change". Payroll tax, the NIIT and state tax are not scaled.
- Moves to another state (US V341): add a state and an age, as many as you plan. State income tax, the Medicaid income limit and the poverty
  line follow from the year of the move, conversions can wait for a move to a state with no income tax, and the page says what doesn't follow
  (premiums, living costs, property tax). The whole move year is taxed in the new state.
- Home moves (US V342, Canada V198): sell your home at an age and buy another or rent, as many times as you plan. The sale pays the selling costs and the
  mortgage still owed, then the next home's down payment and closing costs; what is left goes to the brokerage (Canada: non-registered) account, and a shortfall comes
  from savings. In the US the gain above the $250,000 / $500,000 exclusion is taxed, by the state the home is in, and each row says what the move did.
- Income tax for all 50 states and DC from one researched rules table (see `docs/state-tax-rules.md`). Pennsylvania, New Jersey and
  Massachusetts tax contributions other states deduct (401(k), IRA or self-employed plans, by state); the planner charges that
  tax now and leaves the same dollars untaxed by the state when you withdraw them. Arkansas, Delaware, DC, Kentucky, Mississippi
  and Missouri let a couple work out each spouse's tax separately on one return, and the planner does so when it costs less;
  Nebraska's tax is never more than the federal income tax. Delaware's $12,500 exclusion from 60 covers interest, dividends and
  gains as well as pensions and withdrawals, for each spouse. New Jersey's unused retirement exclusion covers interest,
  dividends and gains from 62 with little or no pay; Vermont's first $5,000 of long-term gains is free; Virginia couples
  who both have income get the spouse tax adjustment.
- Standard or itemized deduction, the senior deduction, the Child Tax Credit and Credit for Other Dependents, the
  QBI deduction, payroll taxes including the Additional Medicare Tax, and self-employment tax.

**Accounts and income**
- Four retirement accounts per partner (traditional and Roth 401(k) and IRA), with employer match, profit sharing,
  catch-up contributions, the mega backdoor Roth and the IRS contribution limits. Each partner picks Traditional or
  Roth separately for their own 401(k) and their own IRA contributions.
- Contributions as you know them (US V326 / Canada V180): a 401(k) or RRSP as the percent of pay on your payslip, an IRA in dollars a year, each held to
  the yearly limit, with a line that says the dollars and the most allowed. "The maximum" still follows the limit, and a plan saved earlier
  keeps its share of the limit until you switch.
- Canada (V214): what is left after tax counts the OAS that the last return makes you pay back (up to about $5,000 less when a large RRSP is left), and the minimum tax on a very large gain uses the current shares of British Columbia (40%) and Newfoundland and Labrador (62.1%).
- US (V355): testing lower federal tax rates without lowering the rates on gains no longer taxes large gains above the ordinary rates.
- Canada (V212) and US (V353): where a partner dies in the plan before their retirement age, the FIRE number reads the right first retired year.
- Canada (V211): the pension split is chosen with everything in the year's tax, Quebec's health contributions and the dividend credit included. Most couples with splitting on see a little less tax.
- Canada (V208): pension splitting counts the year's own RRSP or RRIF withdrawals and the meltdown, and from 71 up to half of all a RRIF pays can be split, not only the yearly minimum. Most plans with splitting on show less tax.
- Canada (V206): for a couple, the start-age card also compares every pair of CPP start ages, one partner's against the other's, and searches again from a better pair when it finds one.
- Canada: a rough CPP (or QPP) estimate on a button (V205), from your pay and ages with the real benefit formula, in the setup and under the amount. You can give the age you started working in Canada, or
  the pay of better years. It counts that CPP started before 65 loses less for somebody who stops work early, and a note says when a typed amount may be too high for an early stop.
- US: a rough Social Security estimate on a button (V326), from your pay and ages with the real benefit formula. It assumes a career at about
  today's pay, says so, and is never filled in by itself. Somebody who used to earn more, or is retired, can give the pay of their best earning years and the age those ended (V331).
- The traditional IRA deduction phases out for a partner covered by a workplace plan (IRC 219(g), the first plan year's ranges); the
  nondeductible part is still contributed and becomes after-tax basis.
- Traditional IRA after-tax basis per partner (a slider for the share of today's balance, plus the nondeductible
  contributions): draws, RMDs, 72(t) payments and Roth conversions come out pro rata, partly tax-free (Form 8606).
- The Roth IRA income limit (IRC 408A(c)(3), the 2026 ranges): the part of a Roth IRA contribution over it stays in ordinary
  savings, and a line under the IRA type says how much, at which ages and where it goes.
- A backdoor Roth box per partner ("Use a backdoor Roth over the income limits"), for either IRA type: each year the
  nondeductible part of a traditional IRA contribution, or the part of a Roth one over the income limit, is converted to the Roth
  IRA, taxed pro rata on that partner's whole traditional IRA and its after-tax basis (Form 8606).
- Roth access rules (basis, five-year conversions, earnings), the 10% early-withdrawal penalty per account,
  Rule of 55 and 72(t) payments, and required minimum distributions.
- What you paid for the brokerage account is remembered through a market fall (US V334 / Canada V186), so a recovery up to that amount is not taxed as a
  gain in the historical, Monte Carlo and market-scenario views. A loss from a sale is not used to lower other tax.
- Canada (V187): a couple's unused age and pension credits pass from one partner to the other (federal, and every province but Quebec), and Manitoba's
  family tax benefit and personal tax credit are counted.
- Withdrawal timing, when money leaves the account (Market assumptions; a Canadian plan saved before V160 keeps "End of year"): "Through the year" (the default: each dollar spent misses
  half a year of its account's return and each dollar saved or contributed earns it, within 0.05% of a monthly engine over 30
  years), "End of year" (the older convention: withdrawals come out after a full year of growth) or "Start of year" (a full year). Each bond bucket
  is priced at the bond return. The part of an RMD (or of an inherited IRA's scheduled draw) that pays for the year's spending is
  timed like any other withdrawal; the part reinvested, Roth conversions and one-time amounts are not, and the timing never
  changes the year's tax. When a withdrawal empties an account, the growth it missed comes out of the next account with money.
- Income changes: an age-based list of changes to a partner's pay (a raise, a pay cut, unpaid leave) or an "Unemployed" row with a weekly
  benefit and weeks (up to the row's end month), paid from its start as ordinary income. Unemployed years drop the payroll premium and the job's employer
  health plan, so the marketplace (or Medicare from 65) applies unless an income stream's plan or the other partner's employer plan
  covers them; a self-employed partner can tick Unemployed too (profit stops; the benefit is whatever is entered, default 0). Where two overlap, the later start wins.
- Self-employment with a Solo 401(k), W-2 income streams with their own plan contributions, and inherited
  traditional and Roth accounts under the 10-year rule.
- Social Security with a start age per partner (62 to 70, or up to 75 under an "if the law changes" switch for a
  raised earliest claiming age). Each amount is entered either as paid at the start age or as the benefit at full retirement
  age, which the planner adjusts with SSA's claim-age factors (70% at 62 to 124% at 70 for anyone born 1960 or later; full
  retirement age from the age and the tax year); an "already collecting" box per partner, a start age already past read as
  claiming now, and a guided entry for SSA's Quick Calculator.
- A widowed person's survivor benefit on the late spouse's record (single-person plans): enter SSA's quote at full
  retirement age and when it starts (60 to 70; reduced up to 28.5% before the survivor full retirement age); it is paid
  alongside your own benefit as the higher of the two, in either order. An optional earlier SSA quote finds the widow's limit
  when the late spouse had claimed early; check lines compare the planner's figures with SSA's quotes. With survivor modeling
  for a couple, SSA's survivor rules apply when the late partner's amount is entered at full retirement age (their claim and
  delayed credits, the widow's limit, the survivor benefit from the death year or 60, no survivor benefit for an unmarried
  couple), and the survivor can choose a later start for it (60 to 67, in the survivor group; a note says what it pays and
  when, or why it is not used).
- SSA's spousal benefit for a couple (with the amounts entered at full retirement age, or 0 for a spouse with no own
  benefit): a spouse whose own amount is under half the other's also gets the difference, from the later of the two start ages
  (deemed filing), 62 and a year of marriage, reduced for the spouse's age then (65% at 62 for anyone born 1960 or later), with
  no delayed credits, and with the spouse's own delayed credits taken off it; a check line under the basis choice shows it.
- A "When to claim Social Security" card for a single person, a couple and a widow(er) (with the amounts entered at full
  retirement age): it runs your plan once for every claiming age, for a couple every pair of start ages (Partner A's by
  Partner B's), and for a widow(er) every survivor start (60 to the survivor full retirement age) by every own start, and ranks
  them (money that never runs out first, then the after-tax end value, then the later run-out age); with the cliff plan on, the
  best few are re-checked with their own cliff plan. A shaded grid, the best choice if the plan ends at 80, 85, 90 or 95 (not
  for a couple: survivor modeling covers the first death), for a couple the best "same age for both" pair, and one-click Apply
  (undoable). With survivor modeling, a start at or after the late partner's death age is never paid, so those ages are one
  "not claiming" choice (a "66+" row or column with a line saying why), and a partner who dies by 62 (or by their current age) is not searched.
  It also searches when the survivor's benefit starts (from the death, or 60, to the survivor full retirement age): with both
  partners' starts searched the grid stays Partner A's by Partner B's and each cell shows the pair with its best survivor start;
  otherwise survivor starts by the other partner's starts, or one column. Apply writes that start too.
  Standard projections with guardrails off.
- A Social Security benefit-cut what-if: a percent cut of every benefit (each partner's and the survivor's) from a
  calendar year on, reaching taxes and the ACA and Medicare income tests; a "Use the Trustees' projection" button sets
  the 2026 Trustees Report's 22% from 2033 (the bubble notes the payable share falls to about 62% by 2100, so a long plan
  can test a larger cut); with a cut on, the same button reads "Remove the benefit cut" and sets it back to 0 (with an
  undo). A higher full retirement age is modeled as a cut.

**Healthcare**
- ACA premium tax credit (the current rules, with the higher poverty lines of Alaska and Hawaii, or the enhanced-subsidy bands as an option), Medicaid eligibility (from 2027 with its work rule, which a household income of $580 a month meets), and
  employer coverage of a retired spouse. With the cliff guard on, a year that can settle on either side of the 400% line, because the
  full premium itself takes a larger withdrawal, settles under it with the credit (single and joint returns).
- The healthcare before Medicare (the premium after leaving work, the ACA and Medicaid switches, and the payroll premiums
  while working) is the first group under Spending, open from the start.
- The premium before 65 can be typed, or estimated from your state and age: the state's average silver price (KFF), raised each year with each partner's
  age by the state's own rules, with a table of every year up to 65. Adults only, before any subsidy. The CSV has a column of it per partner.
- Medical care costs the household pays itself (deductibles, co-pays, dental, vision, medicines), kept apart from household spending, with an
  optional list of changes by age (from an age to an age, another yearly figure).
- A health savings account (HSA) per partner: balance, own and employer contributions held to the year's limits (2027: $4,500 self-only, $9,000
  family; $1,000 more from 55), free of income and payroll tax when made from pay, and ended at Medicare or when the main job stops. It pays
  medical care, long-term care and, once its owner is 65, the standard Part B premium before any other account does, tax-free, as costs come up or
  only once retired. California and New Jersey tax the contributions and dividends. It pays health costs only.
- Medicare premiums and IRMAA surcharges, both rising with prices and medical costs, with the two-year income lookback.

**Conversions and planning**
- A Roth conversion ladder that fills ordinary income, the year's own traditional withdrawals and taxable interest and dividends
  included (and the Social Security its gains make taxable), to the top of a chosen federal bracket, capped $1 below the next IRMAA
  tier and, while the year's income without the conversion is under it, below
  the ACA cliff (with the cliff guard off, below the ACA cliff in every marketplace year, as before).
- The cliff plan (on by default): picks the years to keep income under an ACA, Medicaid or IRMAA line, or to fill
  above one, and, with conversions on, compares the other conversion brackets and per-year conversion sizes, including
  turning a run of over-the-cliff conversions off at once, or not converting at all (judged as the planner would plan the household with conversions off, its stay-unders and withdrawal order included); it keeps a choice only when the
  projection does not run out sooner. The plan search can also turn a year's conversion off when that helps over the whole run.
  The plan's line in "More results" marks a planned year the projection does not carry out, and says so when it counts on Medicaid. With
  guardrails on, a note there and on the Plan optimizer says the plan can differ from the one with them off. A plan that spends less over life than having no cliff plan
  is not picked, unless it makes the money last longer (or puts off drawing on the house); the note then says how much less.
  A conversion start-age search (Off / Quick / Thorough, Quick by default) also tries starting the conversions at later ages
  inside the window and keeps a later start only when the plan lasts at least as long and leaves more after-tax money at the end.
  A year whose income before any withdrawal is already over the planned IRMAA tier stays under the next tier instead.
  The Thorough search then also refines the conversion plan one age at a time, keeping a change only when it never ends worse.
- An optional "Plan for heirs" box (off by default), with the income-tax rate your heirs would pay on inherited 401(k)s and IRAs: every
  plan choice (the cliff plan, conversions, the Plan optimizer, claiming ages) then aims at what they keep, and the automatic plan never
  leaves them less, on its own assumptions, than with the box off.
- An optional tax-aware withdrawal order: the cliff plan also picks years to draw traditional money before taxable,
  and, on separate returns, whose accounts to draw first.
- A Roth conversion bracket search card that shows the after-tax end value at each bracket, and with no conversions
  at all (suggested, with a link to the sidebar box, when not converting does better, or when the plan at your bracket converts nothing anyway), and the conversion
  schedule of the plan in use. The schedule lists every year of the conversion window, and any other year that converts or was held,
  with the reason for each: the bracket filled, or what held the conversion (the ACA 400% line, an IRMAA tier, the cliff
  plan's stay-under, the whole remaining balance, ...), and for a year that converts nothing, why (stayed under a line, no room
  left in the bracket, locked by the 72(t) payments, nothing left to convert, ...); adjacent $0 years with one reason share a
  row. A line under the bracket table names the bracket rows that run out sooner because they convert in years already over
  the ACA 400% line, where the extra tax buys no premium savings.
- A Plan optimizer card that searches whole cliff plans for the most after-tax end value and can apply the plan it finds; an
  applied plan is used only while it still beats the automatic plan on your current inputs (a plan applied earlier for lowest
  lifetime tax + healthcare, no longer offered, keeps working until you clear it). Two more goals rank plans on market history
  (every historical start year, 1928-2025): "Survive the most market histories" (ties are broken by the years the histories that run out fall short, which the card shows) and "Best worst case". If your conversions are
  on, they also try turning them off. The US search also tries the size of the bond reserve and how fast it moves to stocks (never
  below the bonds you already own), and the card names the reserve shapes that held up about as well in market history on the goal
  you chose, whether your current reserve is one of them, and how far the next shape fell behind in plain counts. It shows a range of
  shapes, not one best reserve. They show the result against your current plan in today's dollars, and one Apply sets
  that setting and stores the plan together (one Undo step). A history search can take up to a minute, shows its progress and
  can be stopped. An applied history plan is used only while your inputs are unchanged; it is not used under a market scenario.
  On the after-tax end value goal, a "Search deeper" box (off by default) then improves the plan found a few years at a time: which
  years stay under a line, how much each year converts, and which accounts are drawn first. It offers the improved plan only when it
  survives at least as many market histories, with a middle and a worst-10% result about as good or better, and never one that spends less
  over the plan on your own assumptions. Stop keeps the plan found before it.

## Canada planner

- Federal tax and all 10 provinces (see `docs/province-tax-rules.md`), including the federal and provincial
  credits, the Ontario Health Premium and Quebec's abatement and health contributions.
- RRSP and TFSA balances per partner, each taxed on its owner's return, with RRIF minimums from the owner's 71; an FHSA; CPP or QPP and EI while working.
- RRSP and TFSA contribution room: the room you have now, unused room carried forward, and an optional catch-up amount a year. An employer match uses the same RRSP room.
- Self-employment income (both halves of CPP or QPP, no EI), and the alternative minimum tax on a large gain, with its seven-year carryover; Quebec's own minimum tax (V165).
- CPP (start 60–70), or QPP in Quebec (start 60–72, with its own start-age and survivor rules, V165), and OAS (start 65–70), with the OAS recovery tax. Each amount is entered as paid at the start age, or as the
  amount at 65, which the planner moves to the start age (V151).
- Income streams by owner and kind (employment, or not from work), one-time income by tax treatment (tax-free, pay, ordinary income
  or a capital gain), income changes with EI benefits, and other assets such as a cottage (V151).
- Income-tested benefits: GIS and the Allowance, the Canada Child Benefit, the Groceries and Essentials Benefit,
  the Canada Workers Benefit (with Alberta's and Quebec's own amounts), the larger GIS of a partial OAS (V188), and provincial benefit programs (see `docs/benefits-rules.md`).
- Pension income splitting between partners, solved each year for the lowest combined tax with that year's withdrawals counted.
- An RRSP meltdown ladder that fills a chosen bracket and moves the proceeds to the TFSA while there is room, then spends them (each partner from their own RRSP), with a bracket search card
  that shows the after-tax estate at each bracket.
- An after-tax estate figure that includes the tax on the RRSP/RRIF, deemed gains and provincial probate fees.

## Development

The source is in `src/`: `src/us/` and `src/canada/` for each planner and `src/shared/` for code both use. Edit
`src/`, never `dist/`. `CLAUDE.md` holds the development rules, and `docs/architecture/` explains each area of the
code.

- `npm test` builds `dist/`, then runs the structural checks, the Vitest unit tests and the golden math tests
  (exact to the cent).
- `npm run test:ui` builds and runs the Playwright UI scripts (`test_*.js` at the repo root).
- CI (`.github/workflows/test.yml`) runs both, split into parallel jobs, on every push and pull request to `main` and keeps the built `dist/` as
  the `fire-planner-dist` artifact; on pushes to `main` it publishes that build to GitHub Pages.

The built filenames never change; each planner shows a version badge in its header, and the history is in `git log`.
