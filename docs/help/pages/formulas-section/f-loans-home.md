---
title: Loans, homes and other assets
summary: Payments, balances, buying a home, and things that gain or lose value.
related: loans housing other-assets home-equity
---

::: formula id="payment" title="Loan and mortgage payments" source="arithmetic" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
payment a month = original loan × \frac{*r* × (1 + *r*)^{*n*}}{(1 + *r*)^{*n*} − 1}
interest this month = balance × *r*
paid off this month = payment − interest + extra payment
```
**r** is the yearly rate ÷ 12, **n** the number of months. The payment comes from the original loan and term, not from what you owe now.

::: example id="mortgage" /
:::

::: formula id="card" title="Credit cards and credit lines" source="arithmetic" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
owed = balance × \paren{1 + \frac{yearly rate}{12}}
smallest payment = \larger{your minimum % × owed}{your minimum amount}
payment = \larger{your fixed payment}{the smallest payment} \note{never more than you owe}
```
There are no new purchases on the card.
:::

::: formula id="home" title="Your home" source="planner-rule" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
home value = value today × (1 + home growth)^{years}
home equity = home value − mortgage
\head{When you buy}
cash needed = price × (down payment % + closing cost %)
```
If you pay cash, the cash needed is the price, without closing costs: add them as a one-time expense. Home growth isn't inflation: you set it on its own. In the results, equity counts toward net worth and is spent only when all other money is gone.
:::

::: formula id="home-move" title="A home move" source="planner-rule" row="Home moves" limit="The widowed person's two years are not in it."
```
left over = sale price × (1 − selling costs %) − mortgage owed − value already spent
into savings = left over − down payment − closing costs
\head{Tax on the gain (US only)}
gain = sale price × (1 − selling costs %) − what you paid \note{never below 0}
taxed = gain − tax-free part \note{never below 0}
tax-free part = \cases{$500,000 & for two partners \\ $250,000 & for one person \\ $0 & for a home you bought less than two years before}
```
If “into savings” is below zero, your savings pay the difference that year. In the US, a widowed person usually keeps the $500,000 for two years after the death.
:::

::: formula id="other-assets" title="Cars, land and other things" source="planner-rule" row="Guardrails, benefit cut, Roth income limit, other assets, first part-year"
```
value after *n* years = price × inflation factor × (1 + growth)^{*n*} × (1 − loss of value)^{*n*}
gain on a sale, for property = value × (1 − selling costs %) − what you paid, with buying costs \note{never below 0}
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
