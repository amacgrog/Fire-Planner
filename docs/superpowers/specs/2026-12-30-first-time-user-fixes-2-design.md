# First-time user fixes, second round: seven clear errors

Status: asked for by the owner on 2026-12-30 (spec, plan, review, then fix, in one run and one PR). Written against `main` at `5d140c1`
(#261, US V337, Canada V193). Everything measured here used invented households.

## Why

Two reviews of the #261 build as a first-time user found seven places where the planner says something untrue, compares against an
answer nobody gave, or takes a mistyped figure without a word. The engine's results don't change, apart from the US example household,
whose inputs do (item 3), and the housing comparison (item 1).

## 1. The housing goal compares only with a home or a rent that was entered (both planners)

**Today.** `houseVariants` patches only `tenure`. An owner is compared with a rent of $0 and a renter with a home of $0, the blank plan's
placeholders. Reproduced: a renter of 35 with no home entered reads "Buying the home in your housing settings would leave about $19K a year
more room than renting."

**A second fault in the same line.** For a renter the variant is `tenure: 'own'`, which hands over the home without paying for it: no price,
no down payment, no closing costs, and the `mortgage` still owed, which is $0 on a new plan. Measured on that renter with a $400,000 home
and its yearly costs entered: "own" gives $9.4K a year more room, really buying it (20% down, closing costs, a loan) $7.2K less. So asking only for
the home's price would still give a wrong answer, with the wrong sign.

**After.**

| Plan | Compared with | Needs | Without it |
|---|---|---|---|
| Rent | Buying as Rent → Buy does, at the later of the buy age and the age now | what the setup asks of Rent → Buy: home value, buy age, property tax, insurance, upkeep | "To compare with buying, choose Rent → Buy in Housing and enter the home's price and costs." Link: Housing settings → |
| Own | Renting at the entered rent | a rent | "To compare with renting, enter what you would pay in rent." Link: Enter a rent → |
| Own, with a mortgage | also the extra payment, as today | nothing more | the payoff sentence stands alone, followed by the sentence above |
| Rent → Buy | Renting throughout, as today | nothing more: both sides are already required answers | |

- "Needs" is read from the setup table: `neededItems` of the plan with the other tenure. A home value or a rent of $0 also counts as not
  entered, which covers plans from before the setup record.
- An owner has no rent box today. It shows for an owner while the goal is chosen, with the note "Only for comparing owning with renting: your plan
  doesn't pay it."
- The sentences name the figure they rest on, because an older plan may still hold the example's: "Renting at $2,500 a month would leave
  about …" and "Buying the $400,000 home at 40 would leave about …" ("now" at the age now).

## 2. A hint for figures that look mistyped (both planners)

The style of `spendingText`: a line under the box, in the setup and the sidebar. Nothing is blocked or changed.

**Benefits.** The hint shows above the most the program pays anyone, whatever the start age, so no correct entry sets it off:

| Box | Most, a month, 2027 (2026) | From |
|---|---|---|
| Social Security | $5,358 ($5,181), starting at 70 | SSA, "Maximum-taxable benefit examples" and KA-01897 |
| CPP | $2,241 ($2,141): $1,578.42 ($1,507.65) at 65, 42% more at 70 | Canada.ca, CPP amounts; the factor is the planner's own |
| QPP | $2,507 ($2,394): the same at 65, 58.8% more at 72 | Retraite Québec, already in the year tables |
| OAS | $1,145 for 2027: the maximum at 65, 36% more at 70, 10% more from 75 | the benefit rules and factors the planner already has |

"Social Security pays at most about $5,358 a month (2027, starting at 70). This box is for one month: if $32,000 is for a year, enter $2,667."
The second sentence shows only when a twelfth is itself possible. The maxima go in the year tables. A spousal benefit is at most half of a worker's and is
worked out by the planner, so it never trips the line. A couple's two benefits typed in one box can trip it, which is right.

**Pay.** Under every yearly pay of somebody still working: "About $583 a month." Under $15,000 it goes on: "This box is for a whole year: if $7,000 is
what you earn in a month, enter $84,000." The line is the planner's own; the US federal minimum wage, full time, comes to $15,080. Part-time
pay is often under it, so the words don't call it wrong, and the line is amber only when the household's spending is entered and above all its pay.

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

So the example becomes Tight at any ordinary rate: history holds up in 79%, just under the 80% line. That is an honest result and the example
keeps it. The landing page's heading, figures, chart and text come from the engine at build time; one sentence is added: "They each put 9% of their pay into a 401(k)."

**(b) `budgetText`.** When the saving comes to at least half of what is missing, the last sentence reads "If that is not what you planned, check your yearly saving
and the spending figure."

## 4. "You entered" only for what was entered

- The history line: "These runs use what markets actually returned, not the 7% this plan assumes." It is true whether or not the person changed it.
- The same claim: the lower-returns note ("not the return you entered") and three help lines (charts, searches, the Canadian optimizer).

"You entered" stays where the setup asks: spending, saving, balances, benefits.

## 5. The penalty sentence names the penalty's years (US)

`contributionDraws` also returns `penaltyFrom` and `penaltyTo`, the first and last of its years with a penalty. The penalty sentence uses them. After the
other sentence it reads "in those years" when the ranges agree, else "Early-withdrawal penalties from age 53 to 59 come to about $4K."

## 6. The rate of the loan for a home bought later (both planners)

A Rent → Buy plan with a loan uses `mortgageRate`'s default (5.5% in the US; Canada's own), says so nowhere, and shows an empty box. "Assumptions we chose"
lists "Mortgage interest rate" beside the loan's length when a purchase is financed, and the box shows a value the plan uses as an assumption. The key stays unanswered in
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
- Whether the US example should have an employer match, now that it reads Tight.

## Left for later

"Not asked, because the yearly pay is $0" on the untouched first setup step; the Checked line ignores the state or province; the ACA subsidy is off by default; no CPP estimate, and QPP
wording; the nest-egg tile beside the verdict; the yearly table's bonds and cut-off column; the same hint for the widow's and late spouse's benefit boxes.

## Sources

- SSA, https://www.ssa.gov/oact/cola/examplemax.html and https://www.ssa.gov/faqs/en/questions/KA-01897.html: read through a search limited to ssa.gov on 2026-12-30; the site refuses automated reads.
- Canada.ca, https://www.canada.ca/en/services/benefits/publicpensions/cpp/amount.html: read 2026-12-30 (page dated 2026-12-29). The 2026 maximum is Retraite Québec's, already in the tables; the two plans pay the same.
- Vanguard, "How America Saves 2026", figure 31, as quoted by https://wealthvieu.com/retirement/401k/average-401k-contribution-rate/: read through a search on 2026-12-30.
