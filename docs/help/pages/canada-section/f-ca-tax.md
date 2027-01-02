---
title: Income tax in Canada
summary: Federal and provincial tax, the minimum tax, and the tax on what is left at the end.
related: ca-pension-splitting f-ca-benefits f-ca-accounts canada
---
Each partner has their own return. Half of a [capital gain](term:capital-gain) counts as income. A dividend from a Canadian company counts at 138% of what you got, and a credit takes most of that back.

::: formula id="federal" title="Federal income tax" source="ca-index ca-t4127" row="Canada: income tax"
```
tax = tax on the brackets − 14% × your credit amounts \note{never below 0}
```
::: table name="ca-brackets" /

Everyone has the basic personal amount, {{ca.bpa}}. Between {{ca.bpa.from}} and {{ca.bpa.to}} of income it shrinks to {{ca.bpa.min}}. From 65 there is an age amount of {{ca.age.amount}}, less 15% of income over {{ca.age.line}}. The first {{ca.pension.amount}} of pension income is a credit amount too. A credit is worth 14% of the amount, whatever your bracket. If one partner's income is too low to use their age and pension amounts, the rest lowers the other partner's tax, here and in every province but Quebec.

::: example id="ca-federal" /
:::
::: formula id="provincial" title="Provincial income tax" source="ca-t4127 ca-qc-2027" row="Canada: income tax"
```
tax = tax on the province's brackets − its credit rate × its credit amounts
```
::: table name="ca-provinces" /

Some provinces add to this, and the planner follows them: Ontario's surtax and health premium, Quebec's health contributions, Manitoba's family tax benefit, and tax cuts for low incomes. Ontario's brackets at $150,000 and $220,000 and its health premium don't rise with prices. In Quebec, credits one partner has no tax for go to the other. British Columbia holds its brackets and amounts still through 2030, and the planner does too. Manitoba's brackets and amounts don't rise with prices at all, so tax there takes a growing share. Prince Edward Island's law doesn't raise its amounts by itself either, but the planner assumes they rise with prices: if they don't, later tax there is higher than shown. In Quebec the federal tax is 16.5% lower.

::: example id="ca-province" /
:::
::: formula id="minimum" title="The minimum tax" source="ca-t691 ca-qc-amt ca-amt-provinces" row="Canada: minimum tax" limit="In British Columbia and Newfoundland and Labrador the planner adds too little. It has the rates of 2025, 34.9% and 60%. Their laws give 40% and 62.1% now. On a gain of $900,000 that is up to about $1,200 and $500. Quebec isn't in that calculator; its own minimum tax was read on the 2026 form, and the planner leaves out the deductions that form adds back."
```
minimum = 20.5% × (income with the whole gain − exemption) − \frac{14% × your credit amounts}{2}
added = minimum − your regular federal tax \note{if that is more than 0}
```
The exemption is {{ca.amt.exemption}}. It matters mostly in a year with a very large gain. What you paid extra can lower your regular tax in the next seven years. A province adds its own share, and Ontario's surtax counts it. Quebec has a minimum tax of its own instead: 19% over an exemption of {{ca.qc.amt}}, worked out the same way.

::: example id="ca-minimum-tax" /
:::
::: formula id="estate" title="What is left after tax" source="planner-rule" row="Canada: last tax return and probate" limit="The OAS that would have to be paid back on the last return is missing in the planner. If you get OAS and a large RRSP or gain is left, it can show about $5,000 too much. With a small one the difference is nothing. Quebec isn't in the calculator. The probate fees came from TaxTips' pages, not from each province's law."
```
left after tax = everything you own − what you still owe
  − tax on the RRSP, RRIF and LIF, all as income in the last year
  − tax on half of the gains not yet taxed
  − the province's probate fee
```
The TFSA and your home are not taxed. The probate fee counts non-registered accounts, cash, your home and other property. Registered accounts are taken to go straight to the person you named.
:::
