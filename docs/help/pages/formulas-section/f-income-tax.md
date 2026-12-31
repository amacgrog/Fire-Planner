---
title: Federal income tax
summary: Brackets, the standard deduction, the extra deductions from 65, and itemizing.
related: f-gains f-other-federal f-social-security-tax roth-conversions
---
The planner works out a federal return for every year of the plan. All amounts below are for {{year}}. In later years the brackets and deductions rise with the inflation rate you set, as the law does with actual inflation.

::: formula id="brackets" title="Tax on ordinary income" source="rp-2026-35" row="Federal income tax, 2026 and 2027"
```
taxable income = ordinary income − deduction \note{never below 0}
tax = first rate × income inside the first bracket
  + second rate × income inside the second bracket
  + the same for each bracket above
```
**Ordinary income** is pay, pensions, interest, traditional 401(k) and IRA withdrawals, Roth conversions, and the taxed part of Social Security. **Deduction** is the larger of the standard deduction and your itemized deductions, plus the senior deduction.

Each rate applies only to the money inside its bracket. Moving into a higher bracket never raises the tax on the money below it.

::: table name="brackets" /

::: example id="brackets-joint" /

::: example id="brackets-single" /
:::

If you set “Federal income tax rates change, %” (in Profile), every rate is multiplied by 1 plus that percentage from the year you choose. The brackets stay where they are.

::: formula id="standard-deduction" title="Standard deduction and the deductions from 65" source="rp-2026-35 sched-1a" row="Federal income tax, 2026 and 2027"
```
deduction = standard deduction
  + extra amount × number of people aged 65 or older
  + senior deduction × number of people aged 65 or older
\head{For each person 65 or older}
senior deduction = {{senior.amount}} − 6% × MAGI above the start \note{never below 0}
```
**Start** is {{senior.start.single}} for a single person and {{senior.start.joint}} for a couple. **MAGI** is the year's income before deductions. The senior deduction ends after {{senior.last}}, and these amounts do not rise with inflation.

::: table name="deductions" /

::: example id="deduction-65" /
:::

::: formula id="itemized" title="Itemized deductions" source="irc-164 p936 irc-68" row="Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included"
```
itemized = state income tax and property tax, up to a limit
  + mortgage interest × \smaller{1}{\frac{{{mortgage.limit}}}{original loan}}
  + medical costs above {{medical.floor}} of income
```
The **limit** on state and property tax is {{salt.cap}} in {{year}}. It rises 1% a year through {{salt.last}}, then drops to {{salt.floor}}. For very high incomes it shrinks by 30% of the income above {{salt.start}}, but not below {{salt.floor}}. In the top bracket, itemized deductions lose 2/37 of the part that would save tax at 37%.

The planner uses itemized deductions only in years when they are larger than the standard deduction. Gifts to charity are not included.

::: example id="itemize" /
:::
