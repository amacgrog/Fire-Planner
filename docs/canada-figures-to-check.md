# Canada: figures to check in a browser

These are the Canadian rules and amounts that could not be read on the page that sets them, because the page refuses automated readers or is on a site
the build environment cannot open. Each has a stand-in in the planner. The owner will give access to Chrome later (2026-12-26); then work down the
list: read the page, correct the code if it differs, record the source and the date in the rule's `notes`, and delete the row.

A stand-in in `src/canada/` is marked `PLACEHOLDER` with its number here: `grep -rn PLACEHOLDER src/canada`. The provincial
benefits (12 to 20, and Quebec's 6 and 7) are marked in the table itself instead: `'secondary'` in the row's `verified` object.

**Most rows were read on 2026-12-26 without Chrome**, after the owner allowed the provincial sites. The answers are in
[canada-2027-figures.md](canada-2027-figures.md), section 5 (what is wrong), section 6 (22) and its "Still open" line. A row stays here until the code is corrected.

## Quebec: rules the planner replaces with the CPP's or leaves out

| # | What to read | The stand-in now | Where in the code | Page |
|---|---|---|---|---|
| 1 | The QPP surviving spouse's pension: the flat part and percentage by age (under 45, 45 to 64, 65 and over), how it combines with the survivor's own pension, the combined maximum | The CPP's rule and 2026 amounts (`CPP_SURVIVOR`) | `src/canada/core/income/cpp-oas.js` | Retraite Québec, "Surviving spouse's pension"; Act respecting the Québec Pension Plan (CQLR c. R-9) on LégisQuébec |
| 2 | The QPP's reduction for each month before 65 (0.5% to 0.6% by the pension's size) and increase after 65, and the oldest start age | The CPP's 0.6% and 0.7%, start ages 60 to 70 | `cppStartFactor`, `src/canada/core/income/cpp-oas.js` | Retraite Québec, retirement pension |
| 3 | The age at which QPP contributions stop, and the choice to stop from 65 | They never stop while there are wages | `payrollItems`, `src/canada/core/tax/tax.js` | Retraite Québec or Revenu Québec, QPP contributions |
| 4 | Quebec's own alternative minimum tax: rate, exemption, what is added back | Not charged; only the federal one is | `src/canada/core/tax/amt.js` | Revenu Québec, form TP-776.42 |
| 5 | The 2026 Schedule K table for the RAMQ drug premium | The 2025 table, scaled to the 2026 maximum (777.48) | the `qc` row's `healthContributions`, `src/canada/core/tax/province-rules.js` | Revenu Québec, Schedule K (TP-1.D.K) for 2026 |
| 6 | Family Allowance: the income where the minimum is reached | 107,000, a straight line down to it | `qcfa`, `src/canada/core/benefits/benefit-rules.js` | Retraite Québec, Family Allowance amounts |
| 7 | Work premium: the two rates | Worked out from the table's maxima | `qcwp`, same file | Revenu Québec, work premium |

## Other provinces: income tax

| # | What to read | The stand-in now | Where in the code | Page |
|---|---|---|---|---|
| 9 | Each province's 2026 medical expense floor | The 2025 form's amount, raised by the 2026 index rate | `medical` in each row, same file | The 2026 forms 428, once the CRA publishes them |
| 10 | British Columbia: does the pause in indexing, 2027 to 2030, cover the brackets only? | Brackets are indexed every year, so BC tax from 2027 is slightly low | the `bc` row's `indexing`, same file | BC government, personal income tax rates |

## Locked-in accounts

| # | What to read | The stand-in now | Where in the code | Page |
|---|---|---|---|---|
| 21 | The federal 2026 maximum by age, and the November 2025 long bond yield (series V122487) behind it | 3.49%, as a web search quotes OSFI's table; the formula is the regulation's (SOR/87-19) and gives the 4.88% an insurer printed for age 50 in 2025 | `LIF_RATE`, `src/canada/core/accounts/locked-in.js` | OSFI, "Life Income Funds, Restricted Life Income Funds, and Variable Benefits Accounts"; Bank of Canada, V122487 |
| 22 | For each province: the yearly maximum and its rate, the share unlocked and from what age, the earliest start, the small-balance limit. **Quebec first:** search results say it has had no yearly maximum from 55 since January 2025 | The federal rule, whatever law is picked; the field says so | `openYear`, same file (it would read `lockedLawA/B`) | Each pension regulator: FSRA (Ontario), Retraite Québec, BCFSA, Alberta, Saskatchewan FCAA, Manitoba, Nova Scotia, FCNB (New Brunswick), Newfoundland and Labrador |
| 23 | Whether Quebec allows pension splitting on its own return before 65 (search results say only from 65 since 2014) | Both returns split a workplace pension at any age | `buildTaxProfile`, `src/canada/core/income/year-stages.js`, and `solvePensionSplit`, `src/canada/core/tax/tax.js` | Revenu Québec, retirement income transferred to your spouse |

## Provincial benefits

All in `src/canada/core/benefits/benefit-rules.js`.

| # | What to read | The stand-in now | Page |
|---|---|---|---|
| 12 | Ontario Child Benefit (`ocb`): the reduction rate | 8% of income over the threshold | Ontario, Ontario Child Benefit |
| 13 | Ontario Senior Homeowners' Property Tax Grant (`oshptg`): amounts and income limits | 500, falling from 35,000 to 50,000 (couples 45,000 to 60,000) | Ontario, the grant's page |
| 14 | Alberta Child and Family Benefit (`acfb`): the base reduction and the working component's rates | Worked out from the maxima; the working rates from a reviewer | Alberta, Child and Family Benefit |
| 15 | Saskatchewan Low-Income Tax Credit (`sklitc`): reduction rate, child's age limit, single parents | 3.029%, under 18, the dependant amount plus the child amounts | Saskatchewan or the CRA |
| 16 | Saskatchewan Seniors Income Plan (`sksip`): where it ends with a spouse under 60 | The published 11,568, which does not fit the published maximum | The Seniors Income Plan Regulations |
| 17 | Manitoba Child Benefit (`mbmcb`): how it falls between full and nil | A straight line | The Manitoba Child Benefit Regulation |
| 18 | Manitoba 55 PLUS, senior component (`mb55s`): the income counted, and the last six rows of the couples' table | Family income without OAS and GIS; rows filled in from the table's steps | Manitoba Regulation 65/90 |
| 19 | Manitoba Homeowners Affordability Tax Credit (`mbhatc`): the 2026 form | The 2025 maximum of 1,500, indexed; all property tax counts as school tax | Form MB479 for 2026 |
| 20 | Newfoundland and Labrador Child Benefit (`nlcb`) and Income Supplement (`nlis`) | Child Benefit: a straight line between the published ends. Income Supplement: the 2025 benefit year's thresholds | Newfoundland and Labrador, Department of Finance |

## Read since

- **8, Prince Edward Island's 20% bracket over $200,000:** in force for 2026 (CRA, T4032-PE, July 2026, read 2026-12-26). The planner had it.
- **11, British Columbia's July 2026 payroll guide:** read 2026-12-26 and in the test. It showed one figure to correct: the low-income tax reduction is 690 for 2026, not
  575. The same reading confirmed Newfoundland and Labrador's basic amount of 13,094.

The numbers of the rows that are left do not change.

## Not on this list

Things left out on purpose, whatever a page says, are in `docs/canada-parity-roadmap.md` ("Status") and in "Open items: Canada simplifications" in
`docs/next-batches-plan.md`. The earlier, answered questions are in `docs/7k-figures-for-verification.md`.
