---
title: Health insurance before 65
summary: The marketplace credit, its cliff, and Medicaid.
related: health cliff-plan f-medicare
---

::: formula id="credit" title="What you pay for a marketplace plan" source="irc-36b rp-2026-26 hhs-poverty-2026 i8962" row="Health insurance credit"
```
ratio = MAGI ÷ poverty line for your household
you pay = MAGI × the percentage for that ratio, at most the full premium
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
income up to 138% of the poverty line, in a state that expanded Medicaid → Medicaid, premium $0
income below 100% in any other state → no credit, full premium
```
Ten states haven't expanded Medicaid: Alabama, Florida, Georgia, Kansas, Mississippi, South Carolina, Tennessee, Texas, Wisconsin and Wyoming. Wisconsin covers adults up to 100%.

From 2027 a work rule applies. The planner assumes that a retired adult doesn't meet it unless there is a child of 13 or younger at home. Then it charges the full premium. **That is too strict.** A household income of $580 a month or more also meets the rule, and pensions, taxable withdrawals and investment income count. With such an income in the months your state checks, Medicaid would cost you nothing, so the planner's figure is too high. This isn't corrected yet.
:::

**The credit is worked out for the whole year,** on the income you end up with that year.
