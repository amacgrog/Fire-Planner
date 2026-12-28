---
title: Social Security benefits
summary: How the start age, a spouse and a death change what is paid.
related: claiming-age benefits survivor f-social-security-tax
---
You enter the amount from your Social Security statement. If you don't have it, a button gives a rough estimate.

::: formula id="ss-estimate" title="The rough estimate" source="cfr-404 fr-bend" row="" gap="The formula was tested with hand figures. The career it assumes is a guess, so the result can be far from your real benefit." who="session"
```
average monthly pay = today's pay (at most {{wagebase}}) × years of work, at most 35 ÷ 35 ÷ 12
full amount = 90% of the first {{ss.bend1}} + 32% up to {{ss.bend2}} + 15% of the rest
```
Years of work run from age 22 to your retirement age. The result is the amount at full retirement age, in today's dollars, rounded to $50. Self-employed pay counts at 92.35%. With less than ten years of work there is no estimate. If you give your best earning years, their pay counts from 22 to the age they ended, and the pay in your plan counts for the years after, up to 70. The best 35 years make the average. The pay you type counts in full: if you were self-employed, type 92.35% of your profit.
:::

::: formula id="full-age" title="Full retirement age" source="ssa-poms" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
born 1943 to 1954       → 66
born 1955 to 1959       → 66 plus 2 months for each year after 1954
born 1960 or later      → 67
```
The birth year is {{year}} minus the age you entered, so it can be one year off. For survivor benefits, each step comes two years later.
:::

::: formula id="start-age" title="Starting early or late" source="ssa-poms cfr-404" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
early: − 5/9 of 1% for each of the first 36 months, − 5/12 of 1% for each month beyond
late:  + 2/3 of 1% for each month, until 70
```
This applies when you choose “At full retirement age” for your amount. If you choose the amount at your start age, the planner uses it as it is.

::: table name="claim" /

::: example id="claim-62" /

::: example id="claim-70" /
:::

::: formula id="spousal" title="Spousal benefit" source="cfr-404 ssa-poms" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
spousal part = half of the other partner's full amount − your own full amount   (never below 0)
early: − 25/36 of 1% for each of the first 36 months, − 5/12 of 1% beyond
```
It starts when both have claimed. Waiting past full retirement age doesn't raise it. The planner works it out only if you enter the amounts at full retirement age.

::: example id="spouse" /
:::

::: formula id="survivor" title="Survivor benefit" source="cfr-404 ssa-poms" row="Housing, loans, pay, Social Security, withdrawals, inherited accounts"
```
survivor benefit = the late partner's amount × (1 − 28.5% × months early ÷ months from 60 to full age)
paid = the larger of the survivor benefit and the survivor's own
```
If the late partner claimed early, the benefit has a ceiling: what they were getting, or 82.5% of their full amount if that is more. If they waited, their increase passes on. It starts at 60 at the earliest.

If you entered amounts “as paid at the start age”, the planner takes a shortcut: the survivor keeps the larger of the two benefits.

::: example id="survivor" /
:::

::: formula id="benefit-cut" title="Testing a benefit cut" source="planner-rule trustees crs-if13256" row="" gap="No check of this setting is recorded in the register of checks." who="session"
```
paid = benefit × (1 − your percentage), from the year you choose
```
:::

**Left out:** the earnings test for people who claim and go on working, benefits for divorced spouses and children, and the family maximum.
