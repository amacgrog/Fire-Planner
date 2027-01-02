# The formulas the help called "not checked yet" (2027-01-02, US V354, Canada V212)

The help marked 32 places "Not checked yet". Some marks were out of date (a check was on record), some named a limit of a check that had been made, some named a
simplification, and the rest had no check. This round made the missing checks. All of it was done by an AI session of the same kind that wrote the planner; no tax professional has read it.
How to run each script: `outside-check/README.md`. Plans start in 2027 unless a year is given.

**Result: no wrong yearly figure in ordinary plans. Three small errors were found, and corrected the same day (US V355, Canada V214): the Canadian after-tax estate was about $5,000 too high for a person who gets OAS and leaves
a large RRSP; the minimum tax on a very large gain was too low in British Columbia and Newfoundland and Labrador; and a tested cut of the tax rates could overtax a household with large gains.**
The sections below describe the planner as it was found; "After the corrections", at the end, has the results now.

## US

| What | Against | Cases | Result |
|---|---|---|---|
| Size of a Roth conversion | the limits as defined, with the income from Tax-Calculator | 3,954 years with a conversion (250 plans, 2026 and 2027) | 1,484 end at the top of the bracket, 2,468 at $1 under a Medicare line, 2 emptied the account; none above, none unexplained |
| Tax of those years | Tax-Calculator | 1,438 | equal. Other years were left out because Tax-Calculator was given the first year's law only, and the senior deduction ends after 2028 |
| Tax rates raised or lowered | Tax-Calculator with its rates scaled | 1,331 | 1,317 within $1; 14 too high, below |
| Health savings account | own formulas; Tax-Calculator for the tax of 215 working years | 24,000 figures of 8,000 plan years, each year | equal |
| Home moves | own formulas; Tax-Calculator for the tax on 59 sales | 15,887 figures, each year | equal |
| Social Security estimate, solo 401(k) | own formulas | 4,000 each, each year | equal |
| Building the bond reserve | own formula, no cap, no glide | 3,243 years, each year | equal |
| Premium by state and age | KFF's table and CMS's age curves | 2,244 prices, each year | equal |
| Guardrails, benefit cut, other assets, flows of a first part-year | `recomp.mjs`, `recomp2.mjs`, `recomp3.mjs`, already in the folder and run again | 3,247 years; 2,925 years, 878 with a cut (20% from 2034); 36,000 figures; 600 figures | equal |
| Roth income limit | own formula; the starts of the range from Notices 2025-67 and 2026-66 | 3,000 households each year, half inside the range, 60% couples | equal; also one example of Publication 590-A (`official-examples.test.js`) |
| Growth of a first part-year | own formula | 900 figures, each year | equal |
| Tax of a first part-year, with pay before the start entered | Tax-Calculator | 150, each year | 299 of 300 equal; one is $21 apart, the earned income credit of a very low income, which the planner leaves out |

To see that the new scripts can fail, an error was planted on one side of the Social Security estimate, the HSA, the home move, the reserve and the solo limit: each was reported.
The half of the self-employment tax inside the solo formula is worked out in the script and handed to the planner, so this does not test the planner's own figure; that has its own check (`contrib.mjs`).

**Changed tax rates, the 14 cases.** The law taxes gains as ordinary income when that is cheaper. The planner does not, which never matters with today's rates. With the income tax rates halved and
the rates on gains left alone it does: a couple with $119,000 of other income and $421,000 of gains is shown $8,816 too much. Reproduced by hand.

## Canada

| What | Against | Cases | Result |
|---|---|---|---|
| Minimum tax | TaxTips' calculator; the tax with a gain of $250,000 to $1,500,000 less the tax without it | 180, nine provinces, 2026 and 2027 | seven provinces: 140 of 140 within $5. BC and NL: 29 of 40 apart, at most $2,415 |
| Last return and probate | TaxTips' calculator and its probate pages | 108 | without OAS 46 of 54 within $5, 53 within $100. With OAS about $5,000 apart; see below |
| Canada Workers Benefit | TaxTips' calculator | 180 | 2026: 90 of 90 within $5. 2027: TaxTips up to $200 higher |
| Size of a meltdown | own formula | 3,900 years | equal |
| Education grant | own version of the government's rules | 55,962 child-years | equal, the rule for ages 16 and 17 included |

**The last return leaves out OAS that is paid back.** `afterTaxEstate` (`src/canada/core/analysis/estate.js`) calls `personTaxCA` without the OAS, so an RRSP or a gain that lifts the last return over the recovery
threshold costs nothing there. With the recovery added, 47 of 54 cases agree within $5 and 52 within $100. The figure is used by the after-tax estate, the meltdown search and the plan
optimizer's first goal; every plan that leaves a large RRSP is flattered by about the same amount, one that leaves little by nothing (the recovery line is $97,801 in 2027). No yearly figure uses it. To fix: pass each person's OAS.

**BC and NL.** The planner has the province's share of the minimum tax from the 2025 forms: 34.9% and 60%. TaxTips' results fit 40% and about 62.1%. TaxTips is
right. [BC's Income Tax Act](https://www.bclaws.gov.bc.ca/civix/document/id/complete/statreg/96215_01), section 4.8, adds the federal amount times the lowest BC rate divided by the lowest federal rate, rounded to a thousandth:
5.6% / 14% = 0.400. [Newfoundland and Labrador's](https://www.assembly.nl.ca/legislation/sr/statutes/i01-1.htm), section 30 with the definition of "provincial percentage", does the same, rounded to a tenth of a percent: 8.7% / 14% = 62.1%.
To fix: `AMT_PROVINCE_RATE` in `src/canada/core/tax/amt.js`. Both laws tie the share to the two lowest rates, so it should be worked out from them.

**Canada Workers Benefit, 2027.** TaxTips seems to hold the increase of Budget 2026. The government's page of 2027 amounts has the lower figure and does not call the bill law.

## Settled by reading

- **New Jersey and HSAs.** The state's resident return booklet for 2025 lists only Archer MSAs as tax-free and deductible. It never mentions an HSA. The statement of [Assembly Bill 1311](https://pub.njleg.state.nj.us/Bills/2024/A1500/1311_I1.PDF) (2024, a proposal)
  says the federal advantages are not available under the current New Jersey gross income tax. The planner taxes them: right.
- **Guardrails.** [Guyton and Klinger's paper](https://www.financialplanningassociation.org/sites/default/files/2021-11/2006%20-%20Guyton%20and%20Klinger%20-%20Decision%20Rules%20and%20SWR%20%281%29.PDF) (2006): a cut of 10% above 120% of the first rate, a raise of 10% below 80%, as in the planner. The planner leaves out
  that the cut expires 15 years before the end, and the rule that freezes some raises for inflation. (The paper drops its older cap on the raises.)
- **Spending by age.** [Blanchett](https://www.financialplanningassociation.org/sites/default/files/2020-09/MAY14%20JFP%20Blanchett_0.pdf) (2014): from 60 to 90 real spending changed by -0.96% a year on average in his US data.

## Looked wrong and was not

- 44 prices of the premium check differed: the script matched "District of Columbia" with the state of Washington.
- The Roth limit of couples differed: the script had $252,000 as the start of 2027's range; Notice 2026-66 says $250,000, as the planner does.
- Home sales differed from Tax-Calculator in years with a new mortgage (it got no interest to deduct) and after 2028 at 65 or older (the senior deduction).
- Estates were 10% of the OAS apart: the script forgot the 10% rise at 75.
- British Columbia's basic amount of 2027 is wrong in TaxTips, so taxes were compared as differences.

## Still open

- Whole plans with money leaving through the year against another planner: none found can do it.
- The conversion size near the insurance credit's line, before 59½, and the cliff plan's sizes.
- Rent, then buy with cash: `recomp.mjs` differs in 35 of 7,422 figures. The planner charges no closing costs on a cash purchase there, but does in a home move. The help now says so.
- The widowed person's two years in a home sale; a bond reserve with a cap or a glide.

## After the corrections (US V355, Canada V214)

- **Changed tax rates:** all 1,331 years within $1. Two causes, both only with the gains' rates left alone: the cap of IRC 1(h)(1) (`regularTax` in `federal-tax.js`), and the minimum tax, which was worked out at today's rates and then scaled as a whole (`amtTax`'s `gainScale`).
- **Minimum tax:** 175 of 180 within $5. The other five are BC in 2027 at a low income: TaxTips has a basic amount of $32,000 there ($1,052 of tax), known since `2026-12-29-canada-tax-check.md`.
  The two shares stay typed figures; `tests/unit/canada/amt-share.test.js` fails when a rate moves and they do not.
- **Last return:** a new draw of cases. Without OAS 45 of 54 within $5 and 51 within $100; with OAS 48 and 54. The largest gaps are New Brunswick, $379 and $424, with no named cause.
- The figure of $6,127 for the OAS error came from a script that counted the OAS twice when some was already paid back in the year itself; `formulas.mjs` is corrected. The error was at most the year's OAS, less the tax on it.
- **What else moved:** the start-age card and the plan search rank by the after-tax estate. In the Canada UI snapshot's "std R" plan the best start ages are the same and their gain is $98,094, not $99,349.
