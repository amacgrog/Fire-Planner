---
title: CPP, OAS and GIS
summary: Start ages, the survivor's pension, OAS that is paid back, and help for low incomes.
related: ca-cpp-oas f-ca-tax canada survivor
---
::: formula id="start-age" title="CPP and OAS by start age" source="ca-cpp-start ca-qpp" row="Canada: CPP, QPP, OAS, RRIF and LIF"
```
CPP = amount at 65 × \cases{(1 − 0.6% × months before 65) & if you start at 65 or before \\ (1 + 0.7% × months after 65) & if you start after 65}
OAS = amount at 65 × (1 + 0.6% × months after 65)
```
The Quebec plan (QPP) differs before 65: it takes off 0.5% a month for a very small pension and 0.6% for the largest. It can start as late as 72.

Full OAS was {{ca.oas.month}} a month at the start of 2027, the latest amount published. It takes 40 years in Canada after 18; with fewer, enter your share. It goes up by 10% at 75.

::: example id="ca-cpp-start" /
:::
::: formula id="cpp-estimate" title="The rough CPP estimate" source="ca-cpp-act ca-qpp" row="Canada: CPP, QPP, OAS, RRIF and LIF" limit="The formula was checked, not your career. The planner takes today's pay, from the age you started until you stop. Your statement from Service Canada is better."
```
CPP at 65 = basic part + first added part + second added part
basic part = 25% × your average pay, up to the yearly limit
first added part = 8.33% × the same pay, for work since 2019
second added part = 33.33% × pay between the two yearly limits, for work since 2024
```
The basic average runs from 18 to the month the pension starts and leaves out the lowest 17% of the months (15% in Quebec). The added parts count your best 40 years, and a year without work counts as 0. So few people get the full added parts yet.

The planner rounds to $25. It leaves out years with children or a disability, work after CPP starts or after 65, and splits after a divorce.
:::
::: formula id="survivor" title="The CPP survivor's pension" source="ca-cpp-act ca-qpp" row="Canada: CPP, QPP, OAS, RRIF and LIF" limit="For the QPP, the rule comes from Quebec's Act and was tested by hand. No official example was found."
```
\head{From 65}
survivor's part = 60% × their amount at 65 − 40% × \smaller{60% × their amount at 65}{your own amount at 65}
\head{Before 65}
survivor's part = 37.5% × their amount at 65 − 40% × \smaller{37.5% × their amount at 65}{your own amount at 65} + a flat amount
\note{Your own amount counts as 0 until your own pension has started.}
```
The flat amount is {{ca.cpp.flat}} a month. If you started your own CPP early, the part taken off here is not cut for the early start, so you get a little more. The two basic pensions together stop at {{ca.cpp.max}} a month; the newer, enhanced part of CPP comes on top. Both amounts are [estimates for {{year}}](estimates) until the official ones are out.

The QPP combines the two pensions its own way. The flat amount depends on the survivor's age and children. Before 65 you get 37.5% of their amount with nothing taken off for your own pension. From 65 you get 60% less 40% of your own pension as paid, or 37.5% if that is more. Your pension and this part together stop at the QPP maximum for the age you started at, and the flat amount comes on top.

::: example id="ca-survivor" /
:::
::: formula id="oas-recovery" title="OAS that is paid back" source="ca-oas-recovery" row="Canada: income tax"
```
paid back = 15% × net income above {{ca.oas.line}} \note{at most your OAS}
```
Each partner has their own line. It rises with prices. The planner uses the same year's income. The government first estimates from an earlier year and settles up later.

::: example id="ca-oas-recovery" /
:::
::: formula id="gis" title="The Guaranteed Income Supplement" source="ca-oas-payments" row="Canada: GIS and other benefits" limit="The part for a partial OAS follows the Old Age Security Act, section 12(5), and was not compared with a table. With under 10 years in Canada the Act pays less, and that was not checked."
```
GIS = the payment in the government's table for your income without OAS
```
A couple's income is added together. Part of what you earn from work doesn't count. RRSP and RRIF money does; TFSA money doesn't. The planner reads the table's turning points and draws straight lines between them, and uses the same year's income rather than last year's.

**With fewer than 40 years in Canada,** your OAS is smaller and the GIS makes up the missing part. Past the income where the table ends, that extra goes down by 50 cents for each dollar of income, or 25 cents for each partner of a couple. The planner reads an OAS amount at least 4% under the maximum as a partial one, so a full amount typed in a year or two ago still counts as full. It assumes you may get the GIS at all: a sponsored immigrant with under 10 years here may not.

CPP and EI contributions taken from your pay don't count as income. After them, the first $5,000 of pay doesn't count either, nor half of the next $10,000.

::: example id="ca-gis" /
:::
::: formula id="cwb" title="The Canada Workers Benefit" source="ca-cwb" row="Canada: Canada Workers Benefit" limit="The 2027 amounts for Alberta and Quebec are estimates. TaxTips' 2027 version is up to $200 higher, because it seems to count a proposed increase that we could not confirm is law. Quebec isn't in that calculator."
```
benefit = \smaller{27% × pay above $3,000}{the maximum} − 15% × family net income above the start \note{never below 0}
the maximum = \cases{{{ca.cwb.alone}} & alone \\ {{ca.cwb.family}} & for a couple or a parent}
the start = \cases{{{ca.cwb.from}} & alone \\ {{ca.cwb.from.family}} & for a couple or a parent}
```
It pays people who work for low pay, so part-time work in early retirement can bring it. For a couple, the lower earner's pay doesn't count in the family income, up to their own net income and at most {{ca.cwb.second}}. Alberta and Quebec have their own amounts, and the planner uses those.

The disability supplement isn't included. Neither is the rule that leaves out most full-time students.

::: example id="ca-cwb" /
:::
