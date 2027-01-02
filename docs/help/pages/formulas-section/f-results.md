---
title: The results
summary: Today's dollars, the verdict, spending room, history, Monte Carlo and the end value.
related: reading-results charts trust
---

::: formula id="today" title="Today's dollars" source="arithmetic" row="Balances in today's dollars"
```
income or spending in year *n*, in today's dollars = \frac{amount}{(1 + inflation)^{*n*}}
balance at the end of year *n*, in today's dollars = \frac{amount}{(1 + inflation)^{*n* + 1}}
```
**n** is 0 in the first year. A balance is held on the last day of the year, so it is priced a year later.

::: example id="todays-dollars" /
:::

::: formula id="verdict" title="Comfortable, Tight or Short" source="planner-rule" row="Spending room"
```
verdict = \cases{Short & if the money runs out before the end \\ Tight & if it lasts, but there is a debt left, or the home is being spent, or the room is under 10% of your retired spending, or fewer than 80% of past starting years last \\ Comfortable & otherwise}
```
With guardrails on, the deepest cut takes the place of the room: more than 10% is Tight. The 10% and 80% are the planner's own choices, not an official standard.
:::

::: formula id="room" title="How much more you could spend" source="planner-rule" row="Spending room"
```
room = the largest yearly amount that can be added for the whole plan and still lasts
```
It is found by trying, in steps of $100, with steady returns. It is shown rounded down.

A Comfortable plan shows a smaller figure first: about the largest amount you can add and still be Comfortable by the rule above. It counts the room left over, the home, and the past starting years at the higher spending. “More than” means the search stopped before it found a limit.
:::

::: formula id="history" title="Past starting years" source="damodaran shiller cpi" row="Market history"
```
success rate = \frac{starting years in which the money lasts}{starting years tried}
```
Each try uses the real returns and inflation of the years that followed, from 1928 to 2025. A plan of 35 years has 63 starting years to try. They overlap, so they aren't 63 separate experiments.

::: table name="history" /
:::

::: formula id="monte-carlo" title="Monte Carlo" source="planner-rule" row="Bucket strategy and Monte Carlo"
```
one path = blocks of 5 past years in a row, drawn at random until the plan is full
success rate = \frac{paths that last}{all paths}
```
Blocks keep some of the way bad years follow each other. The same plan always gives the same paths. The rates for lower returns use the same starting years or paths, with 1, 2 or 3 points taken off each year's stock return.
:::

::: formula id="end-value" title="What is left after tax" source="planner-rule irc-1014" row="Retirement age, optimizer, claiming age"
```
end value = Roth + brokerage + cash + home equity + other assets + traditional
  − tax on traditional − loans
tax on traditional = \cases{10 × the extra tax on one tenth of it, on top of your last year's income & normally \\ your heirs' rate × the balance & with “Plan for heirs” on}
```
One tenth, because heirs usually have ten years to empty the account. The brokerage account isn't taxed: its gains are wiped out at death.

::: example id="end-tax" /
:::

::: formula id="nest-egg" title="The savings a plan needs" source="arithmetic" row="Retirement age, optimizer, claiming age"
```
savings needed = \frac{yearly cost without loan payments}{your withdrawal rate} + loans still owed + insurance before 65
```
The insurance is there only for a US plan that estimates its premium by state and age: what it costs above Medicare, summed until 65. It uses the prices of your first retired year and leaves out the extra healthcare growth after it, as the yearly cost does.
This is a rule of thumb. The year-by-year plan is the better answer.

::: example id="nest-egg" /
:::
