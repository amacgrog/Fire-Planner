# Canada: figures to check in a browser

These are the Canadian rules and amounts that could not be read on the page that sets them, because the page refuses automated readers or is on a site
the build environment cannot open. Each has a stand-in in the planner. The owner will give access to Chrome later (2026-12-26); then work down the
list: read the page, correct the code if it differs, record the source and the date in the rule's `notes`, and delete the row.

A stand-in in `src/canada/` is marked `PLACEHOLDER` with its number here: `grep -rn PLACEHOLDER src/canada`. The provincial
benefits (14, 15 and 20) are marked in the table itself instead: `'secondary'` in the row's `verified` object.

**Most rows were read on 2026-12-26** and corrected in the code the same day: [canada-2027-figures.md](canada-2027-figures.md) has the figures and the sources.
The rows below are what is left.

## Quebec

| # | What to read | The stand-in now | Where in the code | Page |
|---|---|---|---|---|
| 1 | How the QPP surviving spouse's pension combines with the survivor's own pension, and the combined maximum | The CPP's rule and maximum on the QPP's amounts (`cppWithSurvivor`) | `src/canada/core/income/cpp-oas.js` | Act respecting the Québec Pension Plan (CQLR c. R-9), sections 136 and 136.1, on LégisQuébec. Search excerpts give a different rule from the CPP's: [the check of 2026-12-29](validation/2026-12-29-canada-pensions-check.md), finding 1 |

## Other provinces: income tax

| # | What to read | The stand-in now | Where in the code | Page |
|---|---|---|---|---|
| 9 | Each province's 2026 medical expense floor; New Brunswick's 2026 low-income reduction | The 2025 form's amount, raised by the 2026 index rate | `medical` and New Brunswick's `lowIncomeReduction`, same file | The 2026 forms 428, once the CRA publishes them |

## Provincial benefits

All in `src/canada/core/benefits/benefit-rules.js`.

| # | What to read | The stand-in now | Page |
|---|---|---|---|
| 14 | Alberta Child and Family Benefit (`acfb`): the base reduction and the working component's rates | Worked out from the maxima; the working rates from a reviewer | Alberta, Child and Family Benefit |
| 15 | Saskatchewan Low-Income Tax Credit (`sklitc`): reduction rate, child's age limit, single parents | 3.029%, under 18, the dependant amount plus the child amounts | Saskatchewan or the CRA |
| 20 | Newfoundland and Labrador Child Benefit (`nlcb`) and Income Supplement (`nlis`) | Child Benefit: a straight line between the published ends. Income Supplement: the 2025 benefit year's thresholds | Newfoundland and Labrador, Department of Finance |

## Read since

- **8, Prince Edward Island's 20% bracket over $200,000:** in force for 2026 (CRA, T4032-PE, July 2026, read 2026-12-26). The planner had it.
- **11, British Columbia's July 2026 payroll guide:** read 2026-12-26 and in the test. It showed one figure to correct: the low-income tax reduction is 690 for 2026, not
  575. The same reading confirmed Newfoundland and Labrador's basic amount of 13,094.

The numbers of the rows that are left do not change.

## Not on this list

Things left out on purpose, whatever a page says, are in `docs/canada-parity-roadmap.md` ("Status") and in "Open items: Canada simplifications" in
`docs/next-batches-plan.md`. The earlier, answered questions are in `docs/7k-figures-for-verification.md`.
