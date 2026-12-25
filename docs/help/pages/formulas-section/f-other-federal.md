---
title: Other federal tax rules
summary: Child credits, the minimum tax, business income, filing status, and rate changes you test.
related: f-income-tax f-payroll household
---

::: formula id="child-credits" title="Child tax credit" source="irc-24 rp-2025-32" row="Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included"
```
credit = $2,200 × children of 16 or younger + $500 × older children in your care
reduction = $50 for each $1,000, or part of it, of MAGI above the start
```
**Start** is $400,000 for a couple and $200,000 for others. The credit pays off income tax first. Of what is left, up to $1,700 a child can be paid out to you, but not more than 15% of earned income above $2,500. The $2,200 and $1,700 rise with inflation. An older child counts at 17 and 18, and to 23 as a student.

::: example id="child-credit" /
:::

::: formula id="minimum-tax" title="Alternative minimum tax" source="irc-55 rp-2025-32" row="Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included"
```
exemption = full exemption − 50% × (income − start)   (never below 0)
minimum tax = 26% of ordinary income above the exemption, 28% above $244,500, plus the normal tax on gains
added to your tax = minimum tax − regular tax   (never below 0)
```
In {{year}} the exemption is $140,200 for a couple and $90,100 for others. It starts to shrink at $1,000,000 and $500,000. The standard deduction, state tax and property tax don't count here. Few households owe this tax. A very large gain in one year is the usual cause.

::: example id="amt" /
:::

::: formula id="business-income" title="Deduction for business income" source="irc-199a rp-2025-32" row="Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included"
```
deduction = the smaller of: 20% × business income, and 20% × (taxable income − gains)
```
It shrinks to nothing between $403,500 and $553,500 of taxable income for a couple ($201,750 to $276,750 for others). Below that, someone with at least $1,000 of business income gets $400 or more.

::: example id="qbi" /
:::

::: formula id="filing-status" title="Filing status" source="irc-1" row="Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included"
```
two partners, married            → joint
one person with a child at home  → head of household
the year a partner dies          → joint
the next two years, with a child → joint brackets
after that                       → single, or head of household
```
A couple that marries later files as two single people until then. Married couples filing separately aren't modeled.
:::

::: formula id="rate-change" title="Testing higher or lower tax rates" source="planner-rule" row="" gap="No check of this setting is recorded in the register of checks." who="session"
```
tax from the chosen year on = tax by today's law × (1 + your percentage)
```
It applies to income tax. Payroll tax, the 3.8% tax and state tax don't change. Another setting decides whether it also applies to tax on gains.
:::
