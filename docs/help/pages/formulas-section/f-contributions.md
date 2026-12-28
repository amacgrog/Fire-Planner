---
title: Contributions and their limits
summary: How much can go into each account, and what is deductible.
related: contributions hsa traditional-or-roth mega-backdoor-roth f-roth
---

::: formula id="plan-limits" title="Into a 401(k)" source="n-2026-66 irc-401" row="Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties"
```
as a share of the limit:  your own = your percentage × the limit   (at most your pay)
                          catch-up = your percentage × the catch-up for your age
as a percent of pay:      your own = your percentage × pay   (at most the limit, with the catch-up for your age)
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
deductible = contribution × (1 − (MAGI − start of the range) ÷ width of the range)
```
With a plan at work, the range is {{ira.phase.joint}} for a couple and {{ira.phase.single}} for a single person. If only your spouse has one, it is {{ira.phase.spouse}}. The amount lost is rounded down to $10, and until the end of the range you can deduct at least $200. What isn't deductible becomes [basis](term:basis).

::: example id="ira-deduction" /
:::

::: formula id="roth-limit" title="The income limit of a Roth IRA" source="irc-408a-limit n-2026-66" row="" gap="The Roth IRA income limit is newer than the register of checks. It was compared with the statute and the IRS worksheet when it was built." who="session"
```
most you can pay in = IRA limit × (1 − (MAGI − start of the range) ÷ width of the range)
```
The range is {{roth.phase.single}} for a single person or head of household, and {{roth.phase.joint}} for a couple filing together. The rounding is the same as above: the amount lost is rounded down to $10, and until the end of the range you can pay in at least $200. The start of the range rises with inflation. Its width never does.

MAGI here is counted before the IRA deduction, and Roth conversions are left out. The part over the limit stays in your ordinary savings, or takes the [backdoor](backdoor-roth) if you ticked it.

::: example id="roth-limit" /
:::

::: formula id="solo" title="Contributions from self-employment" source="irc-401 irc-1401" row="" gap="Nobody has checked self-employed contributions inside a whole plan." who="session"
```
counted earnings = profit − half of the self-employment tax
employer part = your profit sharing % ÷ (1 + that %) × counted earnings
your own part = what is left of your limit after any job
```
All of it together stays under the limit for one plan and under your counted earnings.
:::

::: formula id="hsa" title="A health savings account" source="p969 rp-2026-24 cms-2027 ftb-1001 ftb-ca540" row="" gap="The HSA was tested by hand figures and the planner's own tests. It has not been compared with another program." who="session"
```
into it = your own + the employer's   (at most the limit)
it can pay = [start × (1 + return) + into it × (1 + return × part of the year)] ÷ (1 + return × part of the year)
it pays = medical care + long-term care + standard Part B from 65   (at most what it can pay)
end = start × (1 + return) + (into it − what it pays) × (1 + return × part of the year)
```
The limit in {{year}} is {{hsa.self}} for one person or {{hsa.family}} for a family, and {{hsa.catchup}} more from 55. The first two rise with inflation, the third doesn't. **Part of the year** is ½ when money moves through the year ([growth](f-year/growth)).

Your own part leaves your pay before income tax and payroll tax. A self-employed person's leaves income only. A [worked example](hsa) shows one year with and without it.
:::

**Left out:** IRA contributions for a spouse without pay, and 457(b) plans.
