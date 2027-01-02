---
title: How a year is worked out
summary: The order of events in each year, growth, inflation, and when money moves.
related: f-withdrawals f-results reading-results markets
---
The planner goes through your plan one year at a time. Each year starts with the balances the last one ended with.

1. Prices rise. Pay, spending and tax brackets move up with them.
2. Income arrives: pay, pensions, Social Security, other income, [required withdrawals](f-withdrawals).
3. Spending is added up: everyday costs, housing, health, loans, extra and one-time costs.
4. Contributions, conversions and tax are worked out.
5. Balances grow.
6. If money is short, withdrawals cover it, and the tax on them. If money is left, it is saved.

Tax depends on withdrawals, and withdrawals depend on tax. The planner goes round this circle until the numbers stop changing.

::: formula id="money-in-out" title="Money in and money out" source="arithmetic" row="Money conservation"
```
pay + pensions + Social Security + other income + withdrawals + loans taken out
  = spending + tax + contributions + money saved
```
This holds in every year. If the right side is larger and no money is left anywhere, the difference is a **shortfall**, and the plan has run out.

Money saved goes first to fill your emergency cash, then the bond reserve if it is short, then the brokerage account.
:::

::: formula id="growth" title="Growth" source="planner-rule" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts" limit="Whole plans were compared with other planners only for money taken out on January 1. With the normal setting, where it leaves during the year, only a second calculation was made."
```
balance after growth = balance at the start × (1 + return)
missed growth = money withdrawn × return × part of the year
```
**Return** is the investment return for stocks in every kind of account, the bond return for the bond reserve, and the savings rate for cash. **Part of the year** depends on when withdrawals happen: 0 at the end of the year, ½ spread over the year (the normal setting), 1 at the start. New savings gain by the same rule.

::: example id="one-year" /
:::

::: formula id="inflation" title="Inflation and raises" source="arithmetic" row="Pay, rent and housing costs on a path's inflation"
```
price in year *n* = price today × (1 + inflation)^{*n*}
pay in year *n* = pay today × (1 + raise)^{*n*}
health cost in year *n* = cost today × (1 + inflation)^{*n*} × (1 + extra health growth)^{*n*}
```
**n** is 0 in the first year. Each of your own rows can have its own growth rate or none.

With past or random markets, prices follow the inflation of those years. Amounts with a rate of their own, such as rent and pay, are moved by the same difference.
:::

::: formula id="part-year" title="A plan that starts during the year" source="arithmetic" row="Guardrails, benefit cut, Roth income limit, other assets, first part-year"
```
share of the first year = \frac{13 − starting month}{12}
growth in it = (1 + return)^{share} − 1
```
A plan that starts in July has a first year of 6/12. Its spending and pay are cut to that share. For the tax of the year, enter what you were paid earlier in it under [[Partner A income before the start]]. It counts on the return, and the tax already withheld from it isn't charged again.
:::
