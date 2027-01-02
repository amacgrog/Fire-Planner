---
title: Other federal tax rules
summary: Child credits, the minimum tax, business income, filing status, and rate changes you test.
related: f-income-tax f-payroll household
---

::: formula id="child-credits" title="Child tax credit" source="irc-24 rp-2026-35" row="Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included"
```
credit = {{child.credit}} × children of 16 or younger + {{child.other}} × older children in your care
reduction = $50 × \frac{MAGI above the start}{$1,000} \note{the division is rounded up to a whole number}
what is left = credit − reduction \note{never below 0}
```
**Start** is {{child.start.joint}} for a couple and {{child.start.single}} for others. The credit pays off income tax first. Of what is left, up to {{child.refundable}} a child can be paid out to you, but not more than 15% of earned income above $2,500. The {{child.other}} for an older child can only lower the tax. These are the amounts of {{year}}. The {{child.credit}} and {{child.refundable}} rise with inflation; the others are fixed. An older child counts at 17 and 18, and to 23 as a student.

::: example id="child-credit" /
:::

::: formula id="minimum-tax" title="Alternative minimum tax" source="irc-55 rp-2026-35" row="Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included"
```
exemption = full exemption − 50% × income above the start \note{never below 0}
minimum tax = 26% × ordinary income above the exemption \note{28% on the part of it above {{amt.28}}}
  + the normal tax on gains
added to your tax = minimum tax − regular tax \note{never below 0}
```
In {{year}} the exemption is {{amt.joint}} for a couple and {{amt.single}} for others. It starts to shrink at {{amt.start.joint}} and {{amt.start.single}}. The standard deduction, state tax and property tax don't count here. Few households owe this tax. A very large gain in one year is the usual cause.

::: example id="amt" /
:::

::: formula id="business-income" title="Deduction for business income" source="irc-199a rp-2026-35" row="Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included"
```
deduction = \smaller{20% × business income}{20% × (taxable income − gains)}
```
It shrinks to nothing between {{qbi.joint}} and {{qbi.end.joint}} of taxable income in {{year}} for a couple ({{qbi.single}} to {{qbi.end.single}} for others). Below that, someone with at least {{qbi.minimum.income}} of business income gets {{qbi.minimum}} or more.

::: example id="qbi" /
:::

::: formula id="filing-status" title="Filing status" source="irc-1" row="Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included"
```
you file as = \cases{joint & if married, and in the year a partner dies \\ joint brackets & in the next two years, with a child at home \\ head of household & in any other year with one adult and a child at home \\ single & in any other year with one adult and no child}
```
A couple that marries later files as two single people until then. Married couples filing separately aren't modeled.
:::

::: formula id="rate-change" title="Testing higher or lower tax rates" source="planner-rule" row="Testing other tax rates" limit="If you cut the income tax rates a lot and leave the rates on gains alone, a household with large gains is shown too much tax: up to $8,816 in the test, with the rates halved."
```
each tax rate from the chosen year on = today's rate × (1 + your percentage)
```
It applies to income tax, before credits. Payroll tax, the 3.8% tax and state tax don't change. Another setting decides whether it also applies to tax on gains.
:::
