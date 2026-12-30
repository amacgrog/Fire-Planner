---
title: Income tax in Canada
summary: Federal and provincial tax, the minimum tax, and the tax on what is left at the end.
related: ca-pension-splitting f-ca-benefits f-ca-accounts canada
---
Each partner has their own return. Half of a [capital gain](term:capital-gain) counts as income. A dividend from a Canadian company counts at 138% of what you got, and a credit takes most of that back.

::: formula id="federal" title="Federal income tax" source="ca-index ca-t4127" row="" gap="Compared with the worked examples in the CRA's 2026 payroll guides, and with one outside calculator (TaxTips) on 960 test returns, federal and provincial together: 844 came within $5." who="session"
```
tax = tax on the brackets − 14% × your credit amounts
```
::: table name="ca-brackets" /

Everyone has the basic personal amount, {{ca.bpa}}. Between {{ca.bpa.from}} and {{ca.bpa.to}} of income it shrinks to {{ca.bpa.min}}. From 65 there is an age amount of {{ca.age.amount}}, less 15% of income over {{ca.age.line}}. The first {{ca.pension.amount}} of pension income is a credit amount too. A credit is worth 14% of the amount, whatever your bracket. If one partner's income is too low to use their age and pension amounts, the rest lowers the other partner's tax, here and in every province but Quebec.

::: example id="ca-federal" /
:::
::: formula id="provincial" title="Provincial income tax" source="ca-t4127 ca-qc-2027" row="" gap="Compared with the CRA's 2026 payroll guides for nine provinces, and with one outside calculator (TaxTips) for all ten. Quebec couples differ most: the planner does not pass one partner's unused Quebec credits to the other." who="session"
```
tax = tax on the province's brackets − its credit rate × its credit amounts
```
::: table name="ca-provinces" /

Some provinces add to this, and the planner follows them: Ontario's surtax and health premium, Quebec's health contributions, Manitoba's family tax benefit, and tax cuts for low incomes. Ontario's brackets at $150,000 and $220,000 don't rise with prices. British Columbia holds its brackets and amounts still through 2030, and the planner does too. In Quebec the federal tax is 16.5% lower.

::: example id="ca-province" /
:::
::: formula id="minimum" title="The minimum tax" source="ca-t691 ca-qc-amt" row="" gap="Worked out from the form and tested by hand, but not compared with tax software. For Quebec's own minimum tax, how a gain counts and how long the credit lasts are taken from the federal rule." who="session"
```
minimum = 20.5% × (income with the whole gain − exemption) − half of your credits
added = minimum − your regular federal tax   (if that is more than 0)
```
The exemption is {{ca.amt.exemption}}. It matters mostly in a year with a very large gain. What you paid extra can lower your regular tax in the next seven years. A province adds its own share, and Ontario's surtax counts it. Quebec has a minimum tax of its own instead: 19% over an exemption of {{ca.qc.amt}}, worked out the same way.

::: example id="ca-minimum-tax" /
:::
::: formula id="estate" title="What is left after tax" source="planner-rule" row="" gap="The planner's own simplified last return. It has not been compared with a real estate return." who="session"
```
left after tax = everything you own
  − tax on the RRSP, RRIF and LIF, all as income in the last year
  − tax on half of the gains not yet taxed
  − the province's probate fee
```
The TFSA and your home are not taxed. The probate fee counts non-registered accounts, cash, your home and other property. Registered accounts are taken to go straight to the person you named.
:::
