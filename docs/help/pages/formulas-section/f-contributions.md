---
title: Contributions and their limits
summary: How much can go into each account, and what is deductible.
related: contributions hsa traditional-or-roth mega-backdoor-roth f-roth
---

::: formula id="plan-limits" title="Into a 401(k)" source="n-2026-66 irc-401" row="Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties"
```
\head{If you enter a share of the limit}
your own = your percentage × \smaller{the limit}{your pay}
catch-up = your catch-up percentage × \smaller{the catch-up for your age}{the pay that is left}
\head{If you enter a percent of pay}
your own = \smaller{your percentage × pay}{the limit + the catch-up for your age}
\head{Either way}
employer = match % × pay + profit sharing % × pay
```
::: table name="limits" /

The limits rise with inflation, and so does an IRA amount set in dollars a year. If you earned over {{limit.rothcatchup}} at the job (in {{year}}), catch-up money must be Roth. The planner looks at this year's pay for that; the law looks at last year's.

::: example id="limits" /
:::

::: formula id="mega" title="Room for after-tax contributions" source="n-2026-66" row="Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties"
```
room = limit for everything into one plan − your own (without catch-up) − employer money
```
::: example id="mega-room" /
:::

::: formula id="ira" title="IRA contributions and the deduction" source="irc-219 n-2026-66" row="Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties"
```
deductible = \smaller{your contribution}{IRA limit × \paren{1 − \frac{MAGI − start of the range}{width of the range}}} \note{all of it below the range, none of it above}
```
With a plan at work, the range is {{ira.phase.joint}} for a couple and {{ira.phase.single}} for a single person. If only your spouse has one, it is {{ira.phase.spouse}}. The amount lost is rounded down to $10, and until the end of the range you can deduct at least $200. What isn't deductible becomes [basis](term:basis).

::: example id="ira-deduction" /
:::

::: formula id="roth-limit" title="The income limit of a Roth IRA" source="irc-408a-limit n-2026-66" row="Guardrails, benefit cut, Roth income limit, other assets, first part-year"
```
most you can pay in = IRA limit × \paren{1 − \frac{MAGI − start of the range}{width of the range}} \note{the full limit below the range, nothing above it}
```
The range is {{roth.phase.single}} for a single person or head of household, and {{roth.phase.joint}} for a couple filing together. The rounding is the same as above: the amount lost is rounded down to $10, and until the end of the range you can pay in at least $200. The start of the range rises with inflation. Its width never does.

MAGI here is counted before the IRA deduction, and Roth conversions are left out. The part over the limit stays in your ordinary savings, or takes the [backdoor](backdoor-roth) if you ticked it.

::: example id="roth-limit" /
:::

::: formula id="solo" title="Contributions from self-employment" source="irc-401 irc-1401" row="Solo 401(k) contributions" limit="One business per household. The tax on a self-employed income was compared with an outside program separately."
```
counted earnings = profit − \frac{self-employment tax}{2}
employer part = \frac{your profit sharing %}{1 + your profit sharing %} × counted earnings
your own part = your percentage × what is left of your limit after any job
```
All of it together stays under the limit for one plan and under your counted earnings.
:::

::: formula id="hsa" title="A health savings account" source="p969 rp-2026-24 cms-2027 ftb-1001 ftb-ca540" row="Health savings account" limit="No outside program follows an HSA over many years. Only the tax of single working years was compared with one. The state tax of California and New Jersey was not."
```
into it = \smaller{your own + the employer's}{the limit}
it can pay = \frac{start × (1 + return) + into it × (1 + return × part of the year)}{1 + return × part of the year}
it pays = \smaller{medical care + long-term care + standard Part B from 65}{what it can pay}
end = start × (1 + return) + (into it − what it pays) × (1 + return × part of the year)
```
The limit in {{year}} is {{hsa.self}} for one person or {{hsa.family}} for a family, and {{hsa.catchup}} more from 55. The first two rise with inflation, the third doesn't. **Part of the year** is ½ when money moves through the year ([growth](f-year/growth)).

Your own part leaves your pay before income tax and payroll tax. A self-employed person's leaves income only. A [worked example](hsa) shows one year with and without it.
:::

**Left out:** IRA contributions for a spouse without pay, and 457(b) plans.
