---
title: RRSP, RRIF, LIF and RESP
summary: Yearly minimums and maximums, the meltdown, and the education grant.
related: ca-rrsp-meltdown ca-locked-in f-ca-tax canada
---
::: formula id="rrif" title="The RRIF minimum" source="ca-itr-7308" row="Canada: CPP, QPP, OAS, RRIF and LIF"
```
minimum = balance on January 1 × the share for your age that day
```
::: table name="ca-rrif" /

The planner turns the RRSP into a RRIF in the year you turn 71 and takes the first minimum in that same plan year. That fits if your birthday is still to come when the plan starts. If it has passed, the law asks for the first payment a year later than the planner takes it.

::: example id="ca-rrif" /
:::
::: formula id="meltdown" title="The RRSP meltdown" source="planner-rule" row="Canada: whole plans" gap="Only one plan with a meltdown was compared, at fixed yearly amounts. How much to take out was not." who="session"
```
taken = top of the bracket − your other income that year \note{never below 0, and at most what the RRSP holds}
```
::: example id="ca-meltdown" /
:::
::: formula id="lif" title="The most a LIF can pay" source="ca-pbsr ca-osfi-lif ca-lif-laws" row="Canada: CPP, QPP, OAS, RRIF and LIF" gap="For Ontario, British Columbia, Alberta, Nova Scotia and New Brunswick only a few ages were compared." who="person"
```
federal maximum = \frac{balance on January 1}{the cost of $1 a year until 90}
```
The cost uses a government bond yield for the first 15 years ({{ca.lif.rate}} for {{year}}, kept for later years) and 6% after that. In the year you turn 90, all of it can come out. The minimum is the RRIF's.

Each province's law has its own maximum:

::: table name="ca-lif-laws" /

::: example id="ca-lif-max" /
:::
::: formula id="resp" title="The education savings grant" source="ca-cesg" row="" gap="Read on the government's page and tested by hand. The extra grants for lower incomes and the provinces' own grants are left out." who="session"
```
grant = \smaller{20% × what you pay in}{the room}
room = {{ca.resp.year}} × number of calendar years, counting the birth year and this one − the grants so far
```
A year pays at most {{ca.resp.catchup}}, and a child gets at most {{ca.resp.life}} in all, until the year they turn 17. At 16 and 17 it is paid only if enough was paid in by the end of the year they turned 15; the planner takes any earlier saving as enough. You can pay in at most {{ca.resp.contrib}} for each child.

::: example id="ca-resp" /
:::
