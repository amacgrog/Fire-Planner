---
title: Strategies
summary: The rules behind guardrails, the bond reserve, the cliff plan and the searches.
related: guardrails bond-reserve cliff-plan searches
---

::: formula id="guardrail" title="Spending guardrails" source="guyton-klinger" row="" gap="No check of guardrails is recorded, and the paper by Guyton and Klinger has not been read for these help pages. The planner's rule is a simplified version." who="session"
```
rate = last year's withdrawal ÷ savings before it
rate above 1.2 × the first rate → everyday spending × 0.9
rate below 0.8 × the first rate → everyday spending × 1.1
always between 0.5 and 1.5 times your plan
```
A change stays until the next one. One-time costs don't count.

::: example id="guardrail-cut" /
:::

::: formula id="reserve" title="The bond reserve" source="planner-rule" row="Bucket strategy and Monte Carlo" gap="Building up bonds before retirement has not been checked." who="session"
```
target = spending of the first years of retirement, added up for the years you chose
       (less Social Security and pensions, if you chose “net”)
at most: your cap % × savings
glide: target × (1 − years since retiring ÷ glide years)
```
In a down year it pays your spending after cash does. In other years it is refilled by at most one year of spending. It is refilled only once everyone has retired. Before that, a plan that builds its reserve buys bonds in the years set for buying them, and one that buys from now tops them up in the last working year. A plan that retires within the year buys at once (in Canada, over its first years). A reserve held from the start buys none until everyone has retired.

**Down year** means: stocks ended last year below their highest point so far, after inflation, by more than your percentage. With 0% it means a year in which stocks fall.

::: example id="reserve-size" /
:::

::: formula id="cliff" title="The cliff plan" source="planner-rule" row="Cliff plan"
```
for each year near a line:  run the plan staying under it, and run it without
keep the change if:  money doesn't run out sooner, and the after-tax end value is higher
```
:::

::: formula id="searches" title="The plan optimizer and the claiming table" source="planner-rule" row="Retirement age, optimizer, claiming age"
```
better plan = lasts longer; if both last, more left after tax
or, for “Survive the most market histories” = lasts in more past starting years
```
They run your whole plan for each choice they try. They can miss a better plan that they don't try.
:::
