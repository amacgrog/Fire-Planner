---
title: Loans, homes and other assets
summary: Payments, balances, buying a home, and things that gain or lose value.
related: loans housing other-assets home-equity
---

::: formula id="payment" title="Loan and mortgage payments" source="arithmetic" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
payment a month = original loan × r × (1 + r)^n ÷ ((1 + r)^n − 1)
interest this month = balance × r
paid off this month = payment − interest + extra payment
```
**r** is the yearly rate ÷ 12, **n** the number of months. The payment comes from the original loan and term, not from what you owe now.

::: example id="mortgage" /
:::

::: formula id="card" title="Credit cards and credit lines" source="arithmetic" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
owed = balance × (1 + rate ÷ 12)
smallest payment = the larger of: your minimum % × owed, and your minimum amount
payment = the larger of: your fixed payment, and the smallest payment
```
There are no new purchases on the card.
:::

::: formula id="home" title="Your home" source="planner-rule" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
home value = value today × (1 + home growth) ^ years
home equity = home value − mortgage
buying: cash needed = price × (down payment % + closing cost %)
```
Home growth isn't inflation: you set it on its own. In the results, equity counts toward net worth and is spent only when all other money is gone.
:::

::: formula id="home-move" title="A home move" source="planner-rule" row="" gap="No check of home moves against another program is recorded." who="session"
```
left over = sale price × (1 − selling costs %) − mortgage owed − value already spent
into savings = left over − down payment − closing costs
US only:  gain = sale price − selling costs − what you paid
          taxed = gain − $250,000 a person   (never below 0; $500,000 on a joint return)
```
If the second line is below zero, your savings pay the difference that year.
:::

::: formula id="other-assets" title="Cars, land and other things" source="planner-rule" row="" gap="No check of other assets is recorded in the register of checks." who="session"
```
value after n years = price × inflation factor × (1 + growth)^n × (1 − loss of value)^n
gain on a sale, for property = value × (1 − selling costs %) − what you paid, with buying costs
```
A loss on a car isn't deductible, so it changes no tax.

::: example id="car" /
:::

::: formula id="death-debt" title="Loans after a death" source="planner-rule" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
in the year the first partner dies, the loans in your list are paid off in full
```
This applies if you model one partner's death. The mortgage continues.
:::
