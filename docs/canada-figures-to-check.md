# Canada: figures to check in a browser

These are the Canadian rules and amounts that could not be read on the page that sets them, because the page refuses automated readers or is on a site
the build environment cannot open. Each has a stand-in in the planner. The owner will give access to Chrome later (2026-12-26); then work down the
list: read the page, correct the code if it differs, record the source and the date in the rule's `notes`, and delete the row.

A stand-in in `src/canada/` is marked `PLACEHOLDER` with its number here: `grep -rn PLACEHOLDER src/canada`. The provincial
benefits (14 and 15) are marked in the table itself instead: `'secondary'` in the row's `verified` object.

**Most rows were read on 2026-12-26** and corrected in the code the same day: [canada-2027-figures.md](canada-2027-figures.md) has the figures and the sources.
The rows below are what is left.

## Other provinces: income tax

| # | What to read | The stand-in now | Where in the code | Page |
|---|---|---|---|---|
| 9 | Each province's 2026 medical expense floor; New Brunswick's 2026 low-income reduction | The 2025 form's amount, raised by the 2026 index rate | `medical` and New Brunswick's `lowIncomeReduction`, same file | The 2026 forms 428, once the CRA publishes them (New Brunswick's page still offered 2025 on 2026-12-29) |

## Provincial benefits

All in `src/canada/core/benefits/benefit-rules.js`.

| # | What to read | The stand-in now | Page |
|---|---|---|---|
| 14 | Alberta Child and Family Benefit (`acfb`): the rates at which the working component falls | From a reviewer. The CRA's page supports the base rates (read 2026-12-29) | The Act on kings-printer.alberta.ca refuses Chrome; the CRA's benefits calculator would show them |
| 15 | Saskatchewan Low-Income Tax Credit (`sklitc`): the reduction rate | 3.029%, from the CRA's two income limits | The regulation under The Income Tax Act, 2000, section 39 (not read) |

## Read since

- **8, Prince Edward Island's 20% bracket over $200,000:** in force for 2026 (CRA, T4032-PE, July 2026, read 2026-12-26). The planner had it.
- **11, British Columbia's July 2026 payroll guide:** read 2026-12-26 and in the test. It showed one figure to correct: the low-income tax reduction is 690 for 2026, not
  575. The same reading confirmed Newfoundland and Labrador's basic amount of 13,094.
- **15, Saskatchewan's child age and single parents:** read 2026-12-29 in the Act. The planner differs: children count under 19, and a single parent's first child is not counted twice.
  Not corrected yet: [the report](validation/2026-12-29-remaining-official-pages.md), row 3.
- **20, Newfoundland and Labrador's Child Benefit and Income Supplement:** read 2026-12-29 in the regulations. The amounts and rates are the planner's; most of them are not
  indexed, and the planner raises them. Not corrected yet: the same report, row 2.

The numbers of the rows that are left do not change.

## Not on this list

Things left out on purpose, whatever a page says, are in `docs/canada-parity-roadmap.md` ("Status") and in "Open items: Canada simplifications" in
`docs/next-batches-plan.md`. The earlier, answered questions are in `docs/7k-figures-for-verification.md`.
