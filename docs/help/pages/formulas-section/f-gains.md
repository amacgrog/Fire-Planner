---
title: Tax on investments
summary: Gains, dividends and interest in a brokerage account, and the 3.8% tax on them at high incomes.
related: f-income-tax f-withdrawals savings withdrawal-order
---
Only a brokerage account and cash are taxed along the way. Growth inside retirement accounts isn't.

::: formula id="gain-in-a-sale" title="The gain in a sale" source="arithmetic" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
part that is gain = 1 − \frac{basis}{value of the account} \note{never below 0}
gain = amount sold × part that is gain
```
**[Basis](term:basis)** is what you paid. The planner uses the average for the whole account. All gains count as long-term.

::: example id="gain-share" /
:::

::: formula id="gains-tax" title="Tax on long-term gains and qualified dividends" source="rp-2026-35 irc-1" row="Federal income tax, 2026 and 2027"
```
room at 0% = top of the 0% band − ordinary taxable income \note{never below 0}
room at 15% = top of the 15% band − \larger{ordinary taxable income}{top of the 0% band} \note{never below 0}
tax = 15% × gain in the 15% room + 20% × gain above it
```
Gains sit on top of your other income. A deduction that other income doesn't use up covers gains too.

::: table name="gains" /

::: example id="gains-joint" /
:::

::: formula id="investment-income" title="Dividends and interest" source="planner-rule" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
dividends = brokerage balance × dividend yield
taxed like gains = dividends × qualified share
taxed as ordinary income = the rest of the dividends + all interest
```
They are part of your total return, not extra. They are taxed in the year they arrive and added to the basis, so they aren't taxed again when you sell.

::: example id="dividends" /
:::

::: formula id="niit" title="Net investment income tax" source="irc-1411" row="Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included"
```
tax = 3.8% × \smaller{gains, dividends and interest}{MAGI above the start}
```
**Start** is {{niit.joint}} for a couple and {{niit.single}} for a single person. These amounts don't rise with inflation.

::: example id="niit" /
:::
