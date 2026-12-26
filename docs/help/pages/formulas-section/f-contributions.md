---
title: Contributions and their limits
summary: How much can go into each account, and what is deductible.
related: contributions traditional-or-roth mega-backdoor-roth f-roth
---

::: formula id="plan-limits" title="Into a 401(k)" source="n-2025-67 irc-401" row="Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties"
```
your own = your percentage × the limit   (at most your pay)
catch-up = your percentage × the catch-up for your age
employer = match % × pay + profit sharing % × pay
```
::: table name="limits" /

The limits rise with inflation. Your sliders are a share **of the limit**, not of your pay. If you earned over {{limit.rothcatchup}} at the job (in {{year}}), catch-up money must be Roth. The planner looks at this year's pay for that; the law looks at last year's.

::: example id="limits" /
:::

::: formula id="mega" title="Room for after-tax contributions" source="n-2025-67" row="Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties"
```
room = limit for everything into one plan − your own (without catch-up) − employer money
```
::: example id="mega-room" /
:::

::: formula id="ira" title="IRA contributions and the deduction" source="irc-219 n-2025-67" row="Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties"
```
deductible = contribution × (1 − (MAGI − start of the range) ÷ width of the range)
```
With a plan at work, the range is {{ira.phase.joint}} for a couple and {{ira.phase.single}} for a single person. If only your spouse has one, it is {{ira.phase.spouse}}. The amount lost is rounded down to $10, and until the end of the range you can deduct at least $200. What isn't deductible becomes [basis](term:basis).

::: example id="ira-deduction" /
:::

::: formula id="roth-limit" title="The income limit of a Roth IRA" source="irc-408a-limit n-2025-67" row="" gap="The Roth IRA income limit is newer than the register of checks. It was compared with the statute and the IRS worksheet when it was built." who="session"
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

**Left out:** IRA contributions for a spouse without pay, HSAs and 457(b) plans.
