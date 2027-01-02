---
title: Roth accounts and conversions
summary: The pro rata rule, filling a bracket, and what can be taken out when.
related: roth-conversions conversion-ladder backdoor-roth f-withdrawals
---

::: formula id="fill" title="How much to convert" source="planner-rule" row="Roth conversion size" limit="Four things were not part of it: inflation, the line of the insurance credit, the limit before 59½, and the other sizes the cliff plan tries."
```
\head{Convert until}
ordinary income + conversion = top of your chosen bracket + deduction
```
**Ordinary income** includes the taxed part of Social Security, which grows with the conversion, and the traditional withdrawal of that year. Then these limits apply:

- it stays $1 under the line for the insurance credit, if you have the credit that year
- it stays $1 under the next Medicare line, from two years before 65
With the [cliff plan](cliff-plan) on, the planner also tries other sizes year by year, including some past those lines. It keeps the ones that leave more after tax at the end. Of these, it drops a size that would leave you short before 59½. It doesn't check the bracket amount itself for that.

::: example id="fill-bracket" /
:::

::: formula id="pro-rata" title="The pro rata rule" source="irc-408a p590b" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
tax-free part = \frac{after-tax money in all your traditional IRAs}{everything in them}
taxed = conversion × (1 − tax-free part)
```
Each partner's IRAs are counted on their own. 401(k) money doesn't count.

::: example id="pro-rata" /
:::

::: formula id="roth-order" title="Taking money out of a Roth IRA before 59½" source="irc-408a p590b" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
\rows{First, what you paid in & no tax, no penalty \\ Then conversions, oldest first & no tax; 10% on the part you converted less than five tax years ago \\ Last, growth & income tax and 10%}
```
The five years count from 1 January of the year of the conversion. From 59½ on, everything is free. The planner assumes that your first Roth IRA is at least five years old by then.

A **Roth 401(k)** is different: before 59½ each withdrawal is part contributions and part growth, in proportion.
:::

::: formula id="opening-basis" title="If you don't enter what you paid in" source="planner-rule" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
assumed contributions = \frac{balance}{2}
```
That applies to a Roth IRA basis left at 0. Enter the real number from your records if you may need the money before 59½. If there is none, enter 1.
:::
