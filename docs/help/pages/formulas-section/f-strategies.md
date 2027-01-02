---
title: Strategies
summary: The rules behind guardrails, the bond reserve, the cliff plan and the searches.
related: guardrails bond-reserve cliff-plan searches
---

::: formula id="guardrail" title="Spending guardrails" source="guyton-klinger" row="Guardrails, benefit cut, Roth income limit, other assets, first part-year" limit="The check shows that the planner follows the rule written here. The rule itself is simpler than Guyton and Klinger's. They stop the cuts in the last 15 years of a plan, and skip the yearly raise for inflation after some bad years. The planner goes on cutting and always gives the full raise. So their published success rates don't apply to it."
```
rate = \frac{last year's withdrawal}{savings before it}
everyday spending = your planned spending × this year's factor
this year's factor = \cases{last year's factor × 0.9 & if the rate is above 1.2 × the first rate \\ last year's factor × 1.1 & if the rate is below 0.8 × the first rate \\ last year's factor & otherwise} \note{it starts at 1 and stays between 0.5 and 1.5}
```
**The first rate** is the one of the first year with a withdrawal. A change stays until the next one. One-time costs don't count.

::: example id="guardrail-cut" /
:::

::: formula id="reserve" title="The bond reserve" source="planner-rule" row="Bond reserve built before retirement" limit="The years of building were checked without a cap and without a glide. How the reserve is spent and refilled is a [check of its own](checks/bucket-strategy-and-monte-carlo)."
```
full size = spending of the first years of retirement, added up for the years you chose \note{with “net” chosen, that spending is less Social Security and pensions}
share kept = \cases{1 & without a glide \\ 1 − \frac{years since retiring}{glide years} & with a glide, never below 0}
target = \smaller{full size × share kept}{your cap % × savings} \note{without a cap, the first one}
```
In a down year it pays your spending after cash does. In other years it is refilled by at most one year of spending. It is refilled only once everyone has retired. Before that, a plan that builds its reserve buys bonds in the years set for buying them, and one that buys from now tops them up in the last working year. A plan that retires within the year buys at once (in Canada, over its first years). A reserve held from the start buys none until everyone has retired.

**Down year** means: stocks ended last year below their highest point so far, after inflation, by more than your percentage. With 0% it means a year in which stocks fall.

::: example id="reserve-size" /
:::

::: formula id="cliff" title="The cliff plan" source="planner-rule" row="Cliff plan"
```
\head{For each year near a line}
run the plan staying under it, and run it without
\head{Keep the change if}
money doesn't run out sooner, and the after-tax end value is higher
```
:::

::: formula id="searches" title="The plan optimizer and the claiming table" source="planner-rule" row="Retirement age, optimizer, claiming age"
```
better plan = \cases{the one that lasts longer; if both last, the one with more left after tax & normally \\ the one that lasts in more past starting years & with “Survive the most market histories”}
```
They run your whole plan for each choice they try. They can miss a better plan that they don't try.
:::
