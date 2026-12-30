# Canada validation, step 5: GIS and the other benefits (2026-12-29, Canada V187)

**All five were corrected the same day in V188** (this report describes V187). Everything here was done by an AI session; no person with benefits training has read it.

**Result: what the planner has is right; five things are missing or out of date.** The largest hits people without 40 years in Canada.

## What was compared

| What | Against | Level | Result |
|---|---|---|---|
| GIS and Allowance, six household types, October to December 2026 | every row of ESDC's five tables | A | at most $28 a year apart for one amount (the tables go down in steps, the planner in a line) |
| The same, January to March 2027 | ESDC's tables published on 2026-12-29 | A | the planner's estimates are at most $26 a year off; the ten maximum amounts on canada.ca equal the estimate to the cent |
| Canada Child Benefit, Groceries and Essentials Benefit, and the programs of ten provinces | a second version of the rules, written from the government pages as read again that day: 30,000 random households, 3,000 a province (`outside-check/canada/benefits-by-page.mjs`) | A for the amounts, C for the arithmetic | no difference over $5 a year; GIS within $34 (two pensions, table steps) |
| Manitoba 55 PLUS, seven tables | the two regulations, current to 2026-12-26 | A | every amount is in them |
| GIS inside whole plans | the tables at each year's own income: four households, 35 to 40 years (`outside-check/canada/gis-in-plans.mjs`) | A | at most $16 a year apart |

Not read on a government page again: the reduction rates of Alberta's child benefit and of the Ontario Child Benefit (they equal those in PolicyEngine's rules), Saskatchewan's credit (rate worked out from the
two published ends), Quebec's rates of reduction, and the property tax programs.

## What is missing or out of date

| # | Finding | Size | Source |
|---|---|---|---|
| 1 | **A partial OAS pension gets a larger GIS; the planner gives the GIS of a full one.** Someone with 20 years in Canada types half the OAS and loses the other half in the planner, while the government adds it to their GIS | up to $4,575 a year a person with 20 years; more with fewer | ESDC's toolkit prints higher income limits for a partial pension: about $17,000 more for a single person, $34,000 for couples. That is exactly the missing OAS added to the GIS (at 1 year of 40) and taken back at 50 cents, or 25 cents for each of a couple. ESDC's pages do not say it in words |
| 2 | **The Canada Workers Benefit is not modeled, and the page does not say so.** It goes to low pay, so also to a retiree who works part time | up to $1,633 single, $2,813 for a family (2025); a single person with $15,000 of pay and $15,000 from an RRSP: $1,161 | Schedule 6 of 2025: 27% of pay over $3,000, less 15% of income over $26,855 or $30,639. Quebec, Alberta and Nunavut have their own version |
| 3 | GIS counts the whole pay; the law takes off CPP and EI contributions | with $6,000 of CPP: $11 a year at $5,000 of pay, $158 at $10,000, $571 at $20,000, $736 at $25,000 | Old Age Security Act, section 2, as quoted by a search engine (the site refuses); TaxTips says the same |
| 4 | The 2027 GIS tables and the OAS amount ($765.55) are now published; the planner has estimates, and its OAS field starts at $762.50 | at most $26 a year; $37 for OAS | canada.ca and open.canada.ca, 2026-12-29 |
| 5 | Ontario Sales Tax Credit: couples with a partner of 64 or older have their own income limit, $37,273 instead of $36,309 | at most $39 a year | CRA, questions and answers on the seniors' threshold |

**A known choice, not an error:** the planner uses the same year's income, the government last year's. After retirement or a drop in pension a person can ask for the current year's estimate (canada.ca), which is
what the planner does; after a large RRSP withdrawal the real loss of GIS comes a year later.

## Still to compare

- **The government's own calculators:** the OAS estimator could not be opened (its security certificate ended on 2026-12-28), and the CRA's child and family benefits calculator needs a browser (tried later that day: two families, equal; `2026-12-29-remaining-official-pages.md`).
- PolicyEngine has no GIS, so it was used only for the rates above.
- Step 4 of the plan (CPP and QPP start ages, the survivor's pension, RRIF and LIF minimums) and steps 6 and 7 (brute force, whole plans).
