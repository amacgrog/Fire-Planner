---
title: Health insurance before 65
summary: The marketplace credit, its cliff, and Medicaid.
related: health cliff-plan f-medicare
---

::: formula id="credit" title="What you pay for a marketplace plan" source="irc-36b rp-2026-26 hhs-poverty-2026 i8962" row="Health insurance credit"
```
ratio = \frac{MAGI}{poverty line for your household}
you pay = \smaller{MAGI × the percentage for that ratio}{the full premium}
credit = premium − what you pay
```
**MAGI** here counts all of your Social Security, taxed or not. The credit for {{year}} is based on the poverty line of the year before: {{fpl.1}} for one person and {{fpl.next}} for each further one. Alaska and Hawaii have higher lines.

::: table name="aca" /

Between the rows the percentage rises in a straight line. Above four times the poverty line there is no credit. If you tick the box that assumes the enhanced credit returns, the older and lower percentages apply, and there is no cliff.

::: example id="aca-credit" /

::: example id="aca-cliff" /
:::

::: formula id="medicaid" title="Low incomes and Medicaid" source="cfr-medicaid fr-medicaid-work irc-36b" row="Health insurance credit"
```
your insurance = \cases{Medicaid, premium $0 & if income is up to 138% of the poverty line, in a state that expanded Medicaid \\ no credit, full premium & if income is below 100% of it, in any other state \\ a marketplace plan, priced as above & with any other income}
```
Ten states haven't expanded Medicaid: Alabama, Florida, Georgia, Kansas, Mississippi, South Carolina, Tennessee, Texas, Wisconsin and Wyoming. Wisconsin covers adults up to 100%.

From 2027 a work rule applies. A household income of $580 a month meets it, and pensions, taxable withdrawals, Roth conversions and investment income count. So does having a child of 13 or younger at home. The planner looks at the whole year: with less than $6,960 and no such child, it charges the full premium. States check by month, so money you take out once a year may count only in that month.
:::

**The credit is worked out for the whole year,** on the income you end up with that year.
