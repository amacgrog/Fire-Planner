# First-time user fixes, second round: seven clear errors

Status: asked for by the owner on 2026-12-30 (spec, plan, review, then fix, in one run and one PR). Revised the same day after an independent Opus review. Written against `main` at `5d140c1`
(#261, US V337, Canada V193). Everything measured here used invented households.

## Why

Two reviews of the #261 build as a first-time user found seven places where the planner says something untrue, compares against an
answer nobody gave, or takes a mistyped figure without a word. The engine's results don't change, apart from the US example household,
whose inputs do (item 3), and the housing comparison (item 1).

## 1. The housing goal compares only with a home or a rent that was entered (both planners)

**Today.** `houseVariants` patches only `tenure`. An owner is compared with a rent of $0 and a renter with a home of $0, the blank plan's
placeholders. Reproduced: a renter of 35 with no home entered reads "Buying the home in your housing settings would leave about $19K a year
more room than renting."

**A second fault, on both sides.** The comparison moves in or out without a price. For a renter `tenure: 'own'` hands over the home for nothing: a
$400,000 home reads $9.4K a year better, and really buying it (20% down, closing costs, a loan) is $7.2K worse. For an owner `tenure: 'rent'` drops the home with no sale: on the
US example with a paid-off $600,000 home and $2,500 rent, "owning leaves $30K more" is about $2K once the money from the home is invested, and on a Canadian couple the sign
flips. So asking only for the missing figure would still give a wrong answer.

**After.**

| Plan | Compared with | Needs | Without it |
|---|---|---|---|
| Rent | Buying as Rent → Buy does, at the later of the buy age and the age now | home value, buy age, property tax, insurance, upkeep | "To compare with buying, choose Rent → Buy in Housing and enter the home's price and costs. That changes your plan; Undo brings it back." Link: Housing settings → |
| Own | Selling now and renting: the home's value less the mortgage goes into the taxable account, with no gain in it | a rent | "To compare with renting, enter what you would pay in rent." Link: Enter a rent → |
| Own, with a mortgage | also the extra payment, as today | nothing more | the payoff sentence stands alone, followed by the sentence above |
| Rent → Buy | Renting throughout, as today | nothing more: both sides are the plan's own | |

- **Not entered** means: an item the setup would ask for with the other tenure (`neededItems`); a home value or rent of $0; and, on a plan from before the setup record, a
  value that is still the old example's (`isExampleValue`, which respects "They are right").
- The sale counts no selling costs and no tax, the rule the plan already has for a home that pays for spending, and the sentence says so. A home worth less than its loan brings
  $0 and the debt goes with it.
- The sentences: "Selling the home and renting at $2,500 a month would leave about $3K a year more room than owning, before selling costs and tax." / "Owning leaves about $3K a
  year more room than selling the home and renting at $2,500 a month, before selling costs and tax." / "Buying the $400K home at 40, with 20% down and a 5.5% loan, would leave about
  $3K a year more room than renting." / "Renting leaves about $3K a year more room than buying the $400K home at 40, with 20% down and a 5.5% loan." ("now" at the age now, "in cash").
- An owner has no rent box today. It shows for an owner while the goal is chosen, labelled "Monthly rent to compare with", with "Your plan doesn't pay it". It is not one of the old
  example's values "still in your plan". In the US a kept optimizer plan reads "different inputs" after the rent changes: its fingerprint holds the rent of every plan, and taking
  it out would do the same to every saved plan.
- After the code review: a purchase the savings don't cover gives no figure ("Your savings wouldn't cover the down payment and closing costs of the $400K home at 36, so buying
  can't be compared with renting."), because the engine then takes the rest out of the home it has just bought; nor does one after the plan's end. An old plan's example value is asked
  to be changed or confirmed with ✓, the buy age included, so that somebody whose real figure is the example's is not stuck.
- The answer is measured again when the record changes, not only the numbers: "None" for property tax leaves $0 and settles the question.

## 2. A hint for figures that look mistyped (both planners)

The style of `spendingText`: a line under the box, in the setup and the sidebar. Nothing is blocked or changed.

**Benefits.** The hint shows above what a full career at the top pay comes to by the program's own formula, at the last start age. The published maxima ($5,358 for Social Security in
2027) are for somebody starting this year. A younger saver's correct estimate can be higher, most of all for the CPP, whose enhancement phases in until about 2065.

| Box | Line, a month, 2027 | Worked out from |
|---|---|---|
| Social Security | $5,647 | the benefit formula at the wage base (`benefitFromAverage`), 24% more at 70 |
| CPP | $3,448 | a third of the upper earnings ceiling, 42% more at 70 |
| QPP | $3,856 | the same, 58.8% more at 72 |
| OAS | $1,146 | the maximum at 65, 36% more at 70, 10% more from 75 |

Every figure behind them is already in the tables, so no new one is needed. "Even a full career at the top pay comes to about $5,647 a month from Social Security, starting at 70. This box is for one month: if $32,000 is
for a year, enter $2,667." For OAS: "OAS pays at most about $1,146 a month, starting at 70 and past 75." The second sentence shows only when a twelfth is itself possible. A spousal benefit is at most
half of a worker's and is worked out by the planner, so it never trips the line. A couple's two benefits typed in one box can, which is right.

**Pay.** Under every yearly pay of somebody still working: "About $583 a month." Under $15,000 it goes on: "This box is for a whole year: if $7,000 is
what you earn in a month, enter $84,000." The line is the planner's own; the US federal minimum wage, full time, comes to $15,080. Part-time
pay is often under it, and somebody half retired may well spend more than they earn, so the line only offers and is never amber.

## 3. The US example no longer warns about itself

**Cause, confirmed.** `scripts/landing-example.json` sets no contributions, so `defaults` apply: 100% of the 401(k), catch-up and IRA limits, $82,200 a
year on $165,000 of pay. The verdict then says their costs come to $44,000 a year more than their pay.

**(a) The example.** Each partner puts 9% of pay into the 401(k) and nothing into an IRA. Vanguard's "How America Saves 2026" gives an average of 9.3% for ages 55
to 64 (read through a search on 2026-12-30, from a site quoting its figure 31; the report itself was not opened). The rate was picked from that figure, not
from the result. Nothing else about the household changes, and it still has no employer match.

| | Today | 6% | 8% | **9%** | 10% | 12% |
|---|---|---|---|---|---|---|
| Verdict | Comfortable | Tight | Tight | **Tight** | Tight | Tight |
| Past markets survived, of 59 | 49 | 46 | 46 | **47** | 47 | 47 |
| Investable at retirement | $1.15M | $1.10M | $1.11M | **$1.11M** | $1.11M | $1.12M |
| Left at the end | $190K | $59K | $81K | **$89K** | $96K | $107K |
| First year's saving | $82,200 | $9,900 | $13,200 | **$14,850** | $16,500 | $19,800 |
| Pay against costs | $44,000 short | $15,000 left | $13,000 left | **$11,000 left** | $10,000 left | $7,700 left |

Measured with the clock in 2026. The page is built with the year's own tables: in 2027 the counts are 46, 47, 47, 48 and 48, so at 9% it stays Tight, with history at 79%, just under the 80% line,
and 10% would cross it. That is an honest result and the example keeps it. No test pins the word. The landing page's heading, figures, chart and text come from the engine at build time; one sentence is added: "They each put 9% of their pay into a 401(k)."

**(b) `budgetText`.** The saving is read as the larger cause when it comes to at least half of what is missing. Then the last sentence reads "If that is not what you planned, check your yearly saving
and the spending figure."

## 4. "You entered" only for what was entered

- The history line: "These runs use what markets actually returned, not the 7% this plan assumes." It is true whether or not the person changed it.
- The same claim: the lower-returns note ("not the return you entered") and three help lines (charts, searches, the Canadian optimizer), and one in the README.

"You entered" stays where the setup asks: spending, saving, balances, benefits.

## 5. The penalty sentence names the penalty's years (US)

`contributionDraws` also returns `penaltyFrom` and `penaltyTo`, the first and last of its years with a penalty. The penalty sentence uses them. After the
other sentence it reads "in those years" when the ranges agree, else "Early-withdrawal penalties from age 53 to 59 come to about $4K."

## 6. The rate of the loan for a home bought later (both planners)

A Rent → Buy plan with a loan uses `mortgageRate`'s default (5.5% in the US; Canada's own), says so nowhere, and shows an empty box. "Assumptions we chose"
lists "Mortgage interest rate" beside the loan's length when a purchase is financed and the rate was never answered, and the box shows a value the plan uses as an assumption. The key stays unanswered in
the record: choosing Own with a mortgage still asks for the rate.

## 7. The Canadian trust links open the Canadian section

The three `Help.html#trust` links of `src/canada/index.html` (the verdict's two and the limitations callout's) become `Help.html#trust/canada`. That section opens with: "The planner was
written by an AI, and AI sessions did the checks. **This is not an independent audit, and no tax professional has reviewed it.**" and a link to the parts above it. Checked from a cold open at 390 and
1280 px.

## Done when

- Each item has a test that fails on `5d140c1` and passes after.
- No engine output changes for a given set of inputs: `tests/golden.js` and `tests/snapshots/us.json`, `canada.json` are untouched. Only the UI text snapshots move.
- The full suite passes on GitHub on the final commit.

## Open, for the owner. Not built here

- Leading the verdict with the spending that keeps a plan Comfortable. Taking the US example's "$8K more" moved it from Comfortable (83%) to Tight (69%).
- Canada's bond reserve defaults: 5 years with no cap or glide, against 4 years, a 20% cap and a 5-year glide in the US. The Canadian example holds up in 87%
  of past markets at 5 years, 97% at 2, and all 41 at 0.
- ~~Whether the US example should have an employer match, now that it reads Tight.~~ Yes (owner, 2026-12-30): 3% of pay each, half of the first 6%. It reads Comfortable again:
  49 of 59 past markets, $1.14M at retirement, $212K left at 97.
- Whether selling a home in the housing comparison should count selling costs. It follows the plan's existing rule for now, and says so.

## Left for later

"Not asked, because the yearly pay is $0" on the untouched first setup step; the Checked line ignores the state or province; the ACA subsidy is off by default; no CPP estimate, and QPP
wording; the nest-egg tile beside the verdict; the yearly table's bonds and cut-off column; the same hint for the widow's and late spouse's benefit boxes.

## Sources

- The published maxima, for comparison only (no figure of the planner uses them): SSA, https://www.ssa.gov/oact/cola/examplemax.html, read through a search on 2026-12-30; Canada.ca,
  https://www.canada.ca/en/services/benefits/publicpensions/cpp/amount.html, $1,578.42 at 65 for January 2027, read 2026-12-30.
- Vanguard, "How America Saves 2026", figure 31, as quoted by https://wealthvieu.com/retirement/401k/average-401k-contribution-rate/: read through a search on 2026-12-30.
