---
title: CPP, OAS and GIS
summary: Start ages, the survivor's pension, OAS that is paid back, and help for low incomes.
related: ca-cpp-oas f-ca-tax canada survivor
---
::: formula id="start-age" title="CPP and OAS by start age" source="ca-cpp-start ca-qpp" row="" gap="Read on the governments' pages and tested by hand, but not compared with another calculator." who="either"
```
CPP = amount at 65 × (1 − 0.6% × months before 65)   or   × (1 + 0.7% × months after 65)
OAS = amount at 65 × (1 + 0.6% × months after 65)
```
The Quebec plan (QPP) differs before 65: it takes off 0.5% a month for a very small pension and 0.6% for the largest. It can start as late as 72.

Full OAS was {{ca.oas.month}} a month at the end of 2026, the latest amount published. It takes 40 years in Canada after 18; with fewer, enter your share. It goes up by 10% at 75.

::: example id="ca-cpp-start" /
:::
::: formula id="survivor" title="The CPP survivor's pension" source="ca-cpp-act ca-qpp" row="" gap="Worked out from the Act and matched to the government's three published maximums for 2026. For the QPP, how this pension combines with your own was not read, so CPP's rule stands in." who="either"
```
from 65:   60% × their amount at 65 − 40% × the smaller of that share and your own at 65
before 65: 37.5% × their amount at 65 + a flat amount, less the same 40% once your own has started
```
The flat amount is {{ca.cpp.flat}} a month. The two basic pensions together stop at {{ca.cpp.max}} a month; the newer, enhanced part of CPP comes on top. Both amounts are [estimates for {{year}}](estimates) until the official ones are out.

For the QPP the flat amount depends on the survivor's age and children, and from 65 the total is held to Quebec's own maximum.

::: example id="ca-survivor" /
:::
::: formula id="oas-recovery" title="OAS that is paid back" source="ca-oas-recovery" row="" gap="Tested by hand, but not compared with tax software. The planner uses the same year's income; the government first estimates from an earlier year." who="session"
```
paid back = 15% × (net income − {{ca.oas.line}})   (at most your OAS)
```
Each partner has their own line. It rises with prices.

::: example id="ca-oas-recovery" /
:::
::: formula id="gis" title="The Guaranteed Income Supplement" source="ca-oas-payments" row="" gap="Fitted to the government's payment tables of late 2026, but not compared with another calculator." who="session"
```
GIS = the payment in the government's table for your income without OAS
```
A couple's income is added together. Part of what you earn from work doesn't count. RRSP and RRIF money does; TFSA money doesn't. The planner reads the table's turning points and draws straight lines between them, and uses the same year's income rather than last year's.

::: example id="ca-gis" /
:::
