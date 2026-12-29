# Canada validation, step 6: no money lost, and the best answer found (2026-12-29, Canada V189)

Step 6 of `2026-12-29-canada-validation-plan.md`, by an AI session. Nothing in the planner was changed. All of it is level C: the planner is compared with itself or with simple
bookkeeping, so **an error in a tax rule does not show here** (steps 3 to 5 are for that).

**Result: no money appears or disappears, and the spending room, retirement age and start-age answers are right in every plan tried. One thing should be corrected: with guardrails on, the plan search
can offer a plan that leaves a much smaller estate without saying so.**

The made-up plans (`outside-check/canada/random-plans.mjs`) cover ten provinces, singles and couples, working, retired early, pension age and low income, and mix pensions, locked-in accounts, the
meltdown, guardrails, bond reserves, a death, long-term care, a home purchase with an FHSA, loans, children with an RESP, other property and job changes.

## What was checked

| What | How | Size | Result |
|---|---|---|---|
| Money, steady returns | each year: closing savings = opening savings + growth + money in - money out, from the year's row alone | 8,000 plans, 268,747 years, starting in 2026 and in 2027 | equal to the cent |
| Money, real market years | the same on past markets from 1928 | 1,200 plans, 7,138 runs, 214,833 years | equal to the cent |
| A plan starting during the year | the same | 2,000 plans, 66,769 years | equal, but for one year that is $1.29 off: the savings and the first part-year run out together |
| Spending room, or the cut needed | eleven amounts up to the answer must last; nine larger ones must not | 640 plans; in 45 of them no spending level lasts | all agree |
| Earliest retirement, lasting and Comfortable | every retirement age, one by one | 103 working households | all agree |
| CPP and OAS start ages | every CPP age by every OAS age, both partners at once, up to 4,356 combinations a household | 49 households, 93,362 runs | the planner's was the best in all |
| The plan search, no guardrails | one choice for the whole retirement, a change of choice at every third age, then 400 random changes to the plan found | 82 households | never worse than the household's own settings; see below |

"Not a number", a negative balance and spending parts that do not add up were looked for in every year: none.

## The plan search is good, not perfect

In 54 of the 82 households without guardrails nothing better turned up. In 27 the estate could be larger, in 24 of them by less than 0.4%; the largest three were 4.0% ($8,258 of $208,599), 1.5% and 0.7%. In
one the home could be drawn on a year later. The planner's documents already say that the search does not promise the best plan. The deeper search closed part of the gap in the twelve households tried with it.

## To correct: guardrails and the plan search

The search ranks by how long the money lasts, then how late the home is used, then **how much is spent**, and only then by the estate. Without guardrails the spending is the same in every plan. With them, a
plan that leaves more savings early raises the spending, so the search buys spending with the estate, although its goal on the page is the most after-tax estate. The card then says only that the plan "keeps more of
your spending": it names the estate only when it rises.

33 households with guardrails, 25 of them offered a plan (today's dollars; spending is the total over the plan):

| | Households | Largest examples |
|---|---|---|
| Smaller estate, not said | 13 | estate $1,638,222 to $586,006 for $979,127 more spending over 25 years; $977,425 to $421,682 for $150,336 more over 35 years |
| Less spending, not said | 6 | the money lasts to 89 instead of 86 by spending $258,832 less |

The last example of the first row is the one that matters: $555,743 given up for $150,336. Two ways to correct it:

1. **Say it.** The card names every change: estate, total spending, how long it lasts, when the home is used. Small, and the search stays as it is.
2. **Also rank as the US planner does** (`src/shared/core/analysis/spend-floor.js`): a plan that spends less over life than today's ranks below every plan that does not, and beyond that the estate decides.
   This fits the goal's name. It changes the plans offered to households with guardrails. Recommended, together with 1.

The CPP and OAS start-age card uses the same ranking and has the same kind of sentence ("keeps more of your spending or puts off drawing on your home"), so it needs the same correction.

## Limits

- 49 to 103 households for the start and retirement ages: those searches are slow to repeat in full.
- The brute force for the start ages and the plan search leaves out one-off events (loans, one-time income, children); the money checks and nearly half of the room and retirement checks include them.
- The FHSA is not in the rows, so the check follows it by itself; a job change in mid-year with an FHSA made the check up to $60 off, and exact once the change starts in January.
- The first year of a plan that may start with bonds is left out (its split is not in the rows), but was covered in 2,000 plans with bonds earning the same as stocks.
- The market-history goals of the plan search were not checked.

Scripts: `outside-check/canada/money.mjs` and `best-choice.mjs`. Step 7 (whole plans against another program) has not been started.
