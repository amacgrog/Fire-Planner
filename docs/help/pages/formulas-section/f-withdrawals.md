---
title: Withdrawals
summary: Required withdrawals, 72(t), the 10% tax, and how a withdrawal covers its own tax.
related: withdrawal-order sepp-72t rule-of-55 f-roth
---

::: formula id="required" title="Required minimum distributions" source="cfr-401a9 irc-401" row="Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties"
```
withdrawal = \frac{balance at the start of the year}{number for your age}
```
They start at 73, or at 75 if you were born in 1960 or later. The number comes from the IRS Uniform Lifetime Table: 24.6 at 75, 20.2 at 80, 16.0 at 85, 12.2 at 90. The planner always uses that table, even for a spouse more than ten years younger, where the law allows less.

::: example id="rmd" /
:::

::: formula id="sepp" title="72(t) payments" source="irc-72 cfr-401a9" row="Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties"
```
payment = \frac{the account's balance at the start of the year}{life expectancy at your age}
```
It uses the Single Life Table and works the payment out again each year. Payments run for five years or until 59½, whichever is later.

::: example id="sepp" /
:::

::: formula id="penalty" title="The 10% tax on early withdrawals" source="irc-72" row="Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties"
```
penalty = 10% × the taxed part of the withdrawal \note{none if you are 59½, or it is a required or 72(t) payment, or the rule of 55 covers it}
```
The planner uses whole ages. So the year in which you are 59 counts as before 59½, and the year in which you are 60 as after.
:::

::: formula id="gross-up" title="Withdrawing enough to pay the tax" source="arithmetic" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
\head{Find the withdrawal *W* for which}
*W* − extra tax caused by *W* − penalty on *W* = the money you need
```
There is no short formula for W, because the tax changes with it. The planner tries values until it is right to a fraction of a cent. **Extra tax** includes everything the withdrawal sets off: income tax, state tax, more taxed Social Security, tax on gains.

::: example id="gross-up" /
:::

::: formula id="order" title="The order of accounts" source="planner-rule" row="Whole plans"
```
\rows{From 59½ & brokerage → traditional → Roth → cash → bonds → inherited → home \\ Before it & brokerage → penalty-free traditional → cash → bonds → penalty-free Roth → inherited → money that costs the 10% → home \\ Bad years in the Historical view & cash → bonds → the rest}
```
The [cliff plan](cliff-plan) and your own settings can change this. See [which account to spend first](withdrawal-order).
:::

::: formula id="inherited" title="Inherited retirement accounts" source="cfr-401a9 irc-401" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
\head{Traditional, each year}
withdrawal = \larger{\frac{balance}{years left of the ten}}{\frac{balance}{life expectancy}}
\head{Roth}
nothing until the tenth year, then all of it
```
The ten years start in the year after you receive it. Accounts inherited from someone who died before 2020 follow the older rule: a payment over your life expectancy.
:::
