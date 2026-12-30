# Canada validation, step 4: CPP and QPP, the survivor's pension, RRIF and LIF (2026-12-29, Canada V188)

**Numbers 2 and 3 below were corrected afterwards in V189;** number 1 in V192, after the law was read (`2026-12-29-canada-official-pages.md`). This report describes V188 (on V189 `qpp-survivor.mjs` gives, for 2027 under 65, $2,163 too little to $2,556 too much). Everything here was done by an AI session; no person with pension training has read it.

**Result: the CPP, the OAS start ages, the RRIF minimum and the LIF tables that could be opened are right. The Quebec survivor's pension is not:** the planner combines it with the
survivor's own pension by the CPP's rule, and Quebec's is different. That is worth up to about $4,000 a year either way for a widowed person in Quebec with a QPP pension of their own.

## What was compared

| What | Against | Level | Result |
|---|---|---|---|
| CPP start ages, 60 to 70 | canada.ca, "When to start your retirement pension" (2026-10-02) | A | equal: 0.6% a month before 65, 0.7% after |
| OAS by start age, 65 to 70 | the six amounts on canada.ca for January 2027 | A | equal to the cent |
| QPP start ages, 60 to 72 | Retraite Québec: the largest pension a year at each of 13 ages (2026), and a month at 60 and 72 (2026, 2027) | A | within $1 a year; the monthly ones to the cent. For smaller pensions only the range is printed (30% to 36% less at 60), and the planner is inside it |
| CPP survivor's pension, 2027 maximums | canada.ca, payment amounts (2026-12-29): 836.51 under 65, 947.05 from 65, 1,610.10 with one's own | A | equal to the cent. The planner's two estimates for 2027 (244.60 and 1,490.42) agree with the published amounts |
| CPP survivor's pension combined with one's own, 20,000 random pairs, own start from 60 to 70 | the rule in OSFI's 31st actuarial report, A.10: the larger part and 60% of the smaller, a maximum on the base part, the early-start cut on one's own part | A for the rule, C for the arithmetic | no difference over a cent |
| The same, one worked example (800 a month and an own pension from 60) | a retirement specialist's article, as quoted by a search engine | B | 805.12 in both; the person's own pension at 65 (700) was worked back from the quoted figures |
| RRIF minimum, 71 to 95 and over | the CRA's chart of prescribed factors, and its example of 2026-01-07 (75,000 at 73: 4,147.50) | A | 27 of 27 equal |
| RRIF minimum inside whole plans | the factor times the balance the year opened with: a single person and a couple, 60 years with a balance, no bond reserve | A for the factor | equal to the cent |
| Federal LIF maximum, 2026 and 2027, ages 50 to 89 | OSFI's two tables | A | 80 of 80 equal |
| Newfoundland and Labrador LIF maximum 2027, 40 to 89 | the province's table | A | 50 of 50 equal |
| Manitoba LIF factors, to 64 (from 65 all of it is free) | the province's schedule, 6% column | A | equal. Nova Scotia uses the same numbers in the planner; its own schedule could not be read |
| LIF payments inside whole plans | the two tables above: 46 years, federal and Newfoundland | A for the tables | never over the maximum, never under the minimum |

Scripts: `outside-check/canada/pensions.mjs`, `qpp-survivor.mjs` and `rrif-lif-plans.mjs`; the printed figures are in `pensions-printed.json`.

## What should be corrected

| # | Finding | Size | Source |
|---|---|---|---|
| 1 | **QPP survivor's pension with one's own pension: the CPP's rule is used.** Quebec's: **from 65**, the larger of 37.5% of the deceased's base pension and 60% of it less 40% of one's own, at most the largest base pension less one's own; **under 65**, the fixed part and the full 37.5%, with the same maximum. Half of the enhancement comes on top, with nothing taken off | 2027, a year. **Own pension started before 65, person now 65 or over: up to $4,012 too much** ($1,770 with two pensions of 1,000 a month, own from 60). **Under 65: from $2,213 too little to $2,507 too much** ($1,274 too little with 1,000 and 500). Own from 65: at most $268 too little. Own after 65: from $2,402 too little to $1,482 too much | Act respecting the Québec Pension Plan, sections 136 and 136.1, **as quoted by search engines**; a University of Sherbrooke study and two articles, quoted the same way, give the same rule from 65. The page itself is blocked |
| 2 | The QPP survivor's fixed part under 65 is worked out from the maximum and comes out low | $126 a year for a plan that starts in 2026, $50 for 2027 | Retraite Québec's actuarial valuation of 2021 prints the parts for 2022 (524.61 from 45); raised by the plan's indexation they are 610.43 and 626.91 a month, the planner has 599.91 and 622.76. Taken off the three printed maximums of a year (under 45 without and with children, and from 45), these parts leave the same remainder each time, which supports it |
| 3 | A Quebec LIF under 55 uses 2027's rate (6.75%) for a plan that starts in 2026 as well; 2026's is 6.25% | $500 a year more can be drawn per $100,000; only under 55, only plans starting in 2026 | Retraite Québec |

**How sure is number 1?** That the two rules differ is well supported: several independent excerpts agree. One detail carries much of the size: the excerpt says the maximum follows the survivor's own
start age, so it is lower after an early start. Were it not, the gaps for an early start would be $2,766 too little to $982 too much from 65, and up to $4,204 too little under 65. Read sections 136 and 136.1 before changing the code.

## Simplifications, not errors

- **The first forced RRIF payment** comes in the plan year with age 71. The law goes by the age on January 1, so that is right for someone whose birthday is still to come in the plan's first year. For someone
  who has already had it, every forced payment is a year early: on $500,000, $26,400 at the end of the year they turn 71, which the law doesn't ask for yet. The page asks for "Age now" and doesn't say this.
- **A younger spouse's age** can be used for the RRIF minimum (CRA). The planner doesn't offer it. At 72 with a spouse of 62 the minimum on $500,000 would be $17,857 instead of $27,000.
- **The year a LIF is opened:** federal law allows only the months left of the maximum, and Quebec's page puts the minimum at $0. The planner takes a full year of both (`../architecture/canada-accounts.md`).
- The QPP maximum printed from 65 (931.80) is for a contributor who had not started their pension. The planner uses it as a cap for everyone: at most $77 a year too little.

## Not compared

- **LIF tables of Ontario, British Columbia, Alberta, New Brunswick and Nova Scotia:** their pages refuse or could not be found. In the planner the first four use the formula that matches Newfoundland's table.
- One-time unlocking, small balances and "last year's return if more" were not read again. Newfoundland's directive confirms the last one for that province.
- SRPP, the Montreal university's program that the plan names for this step, has no survivor's pension: its functions for it are commented out. It was not run for the start ages, since the official amounts settle them.
- Children's benefits, the $2,500 death benefit, disability pensions, and people who paid into both the CPP and the QPP.

## Sources

- canada.ca: [CPP start age](https://www.canada.ca/en/services/benefits/publicpensions/cpp/cpp-benefit/when-start.html), [CPP amounts](https://www.canada.ca/en/services/benefits/publicpensions/cpp/payment-amounts.html),
  [survivor's pension](https://www.canada.ca/en/services/benefits/publicpensions/cpp/cpp-survivor-pension.html), [OAS start age](https://www.canada.ca/en/services/benefits/publicpensions/old-age-security/when-start.html)
- CRA: [prescribed factors](https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/completing-slips-summaries/t4rsp-t4rif-information-returns/payments/chart-prescribed-factors.html),
  [example](https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/completing-slips-summaries/t4rsp-t4rif-information-returns/payments/example-calculating-minimum-amount.html),
  [income from a RRIF](https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/registered-retirement-income-fund-rrif/receiving-income-a-rrif.html)
- OSFI: [31st actuarial report on the CPP](https://www.osfi-bsif.gc.ca/en/oca/actuarial-reports/actuarial-report-31st-canada-pension-plan), appendix A;
  [LIF tables](https://www.osfi-bsif.gc.ca/en/supervision/pensions/administering-pension-plans/guidance-topic/life-income-funds-restricted-life-income-funds-variable-benefits-accounts)
- Retraite Québec: [2027 key data](https://www.retraitequebec.gouv.qc.ca/en/benefits-amounts-key-data), [2026](https://www.retraitequebec.gouv.qc.ca/en/2026-benefits-amounts-key-data),
  [LIF](https://www.retraitequebec.gouv.qc.ca/en/professionals-employers/professionals-involved-pension-plans/liras-lifs/characteristics-lif),
  [actuarial valuation 2021, part 2](https://www.retraitequebec.gouv.qc.ca/sites/default/files/SiteCollectionDocuments/RetraiteQuebec/en/publications/nos-programmes/regime-de-rentes/evaluation-actuarielle/1004a-actuarial-valuation-qpp-2021-part-2.pdf), appendix I
- [Manitoba's schedule](https://www.gov.mb.ca/asset_library/en/pension/pdf/schedule_lif.pdf); Newfoundland and Labrador's [2027 table](https://www.gov.nl.ca/gs/files/pensions-pdf-max-lif-withdrawal-rates-2027.pdf) and
  [Directive 5](https://www.gov.nl.ca/gs/files/pensions-no5.pdf)
