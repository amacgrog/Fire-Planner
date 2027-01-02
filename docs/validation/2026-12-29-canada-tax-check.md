# Canada: the amounts and 960 returns (2026-12-29, Canada V186)

Steps 2 and 3 of `2026-12-29-canada-validation-plan.md`. The planner was not changed. Scripts: `outside-check/canada/`.

**Corrected the same day in V187**, except Quebec's own transfer (its page is on the blocked list): a couple's unused credits, Manitoba's two credits, the reductions of
Ontario and New Brunswick, and Ontario's surtax on the minimum tax. The same 960 returns then: **844 within $5** (2026: 449 of 480; 2027: 395 of 480, and all 48 of British
Columbia's with TaxTips' amount in a copy of the planner). Every return of Alberta, Saskatchewan, Manitoba, New Brunswick and Nova Scotia agrees. What is left: British Columbia 2027
(TaxTips' amount, 40), Quebec (58), Prince Edward Island (10), Newfoundland and Labrador (6), Ontario's LIFT credit (2). The search for the best pension split was also corrected: under 65 it
could miss by up to about $360 a year. The tables below are the state before (V186).

**V192, run again on 2026-12-30** with fresh answers from TaxTips, after Quebec's transfer between spouses and Prince Edward Island's threshold were corrected: **849 within $5**. Quebec has 41 of 96 (38 before) and 95 within $100;
the largest gap there is $126, a low-income couple in 2027. Left: Quebec 55, British Columbia 40 (TaxTips' amount for 2027 is wrong), Prince Edward Island 8, Newfoundland and Labrador 6, Ontario 2.

## The amounts (step 2)

| What | Against | Result |
|---|---|---|
| Personal, age, pension and spouse amounts and their thresholds, nine provinces, 2026 and 2027 | the CRA's forms TD1 of each province and year (level A) | 142 of 142 match |
| Federal and provincial brackets and rates, 2026 and 2027; Ontario's surtax; BC's and Ontario's basic reduction for 2027 | the CRA's payroll formulas, T4127, 123rd and 124th editions (level A) | all match |
| Ontario's 2026 low-income reduction | the same | **wrong:** 294 in the planner, 300 on the page |

Still to be checked on official pages: the medical expense floors and low-income reductions of 2026 (the forms 428 are not out), Quebec's own amounts (its pages refuse automated readers), and the benefits.

## 960 returns (step 3)

48 random households in each of ten provinces, for both years, against TaxTips' calculators (level B): workers, early retirees, pensioners and low-income pensioners; half couples. Pension splitting is off on both sides.

**762 of 960 agree within $5** (2026: 404 of 480; 2027: 358 of 480, where TaxTips has a wrong amount for British Columbia; with it put right 36 more agree). Every other return has a named cause:

| Cause | Returns | Size | Who is right |
|---|---|---|---|
| BC 2027: TaxTips' basic amount of 32,000 | 40 | $1,052 a person | The planner (T4127, 124th edition: 13,216). With 32,000 put into a copy of the planner, 44 of 48 agree and the other four are the next cause |
| **A couple's unused credits are not passed on** | 46, and some of the BC and Manitoba ones | up to $1,244 outside Quebec; $670 to $1,206 in Quebec | TaxTips: Schedule 2 |
| **Quebec: the unused basic credit of a spouse with no income is not passed on** | 6 | **$2,658 (2026), $2,722 (2027) a year** | Probably TaxTips (line 431 of the Quebec return); the official page is on the blocked list |
| **Manitoba: two credits are missing** | 32 | $47 to $261 alone, to $985 with the transfer | TaxTips: Schedule MB428-A (2,065, and 2,065 at 65, less 9% of income) and Form MB479 (195, and 113 at 65, less 1%), read on the 2025 forms |
| Low-income reductions of 2026 hold 2025's amounts: Ontario and New Brunswick (Newfoundland's too; next row). The 2027 estimates of the last two are a year short | 12 | $5 to $45 | TaxTips |
| Newfoundland's low-income reduction for a pensioner | 6 | planner $25 to $117 lower | Open: the planner has the 2025 form's 997 and 23,928; TaxTips has something smaller |
| Prince Edward Island's low-income reduction | 10 | planner $233 lower at 65 (8), $18 higher under 65 (2) | The planner on age: the 2025 form gives 250, TaxTips leaves it out. The base is open: TaxTips has 23,000, the planner the 2025 form's 22,650 |
| Quebec's drug insurance premium | 44 | $4 to $33, to $126 at low incomes | Open: 777.50 in the planner for both years; TaxTips has 773 and 793 |
| Ontario's credit for low-income workers (LIFT) | 2 | $300 to $370 | Probably TaxTips (not traced to a page); a low earner's credit, small for this planner's users |

From the trial (`2026-12-29-canada-trial.md`): Ontario's surtax on the minimum tax (corrected in V187), and BC's and Newfoundland's minimum tax rates (corrected in V214).

**What this shows.** For single people, and for couples who both use up their credits, Canadian income tax is right to within a few dollars in every province, Quebec included, apart from low incomes in some provinces.
The errors that matter are the couple's transfer and Manitoba. The planner's own pension splitting evens out most retired couples' incomes, so the transfer costs a splitting couple less than the table says; that effect is not measured yet.

**Not covered:** children, medical expenses beyond one case, pension splitting, self-employment, and every benefit (GIS first).
