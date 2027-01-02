# Canada validation, step 1: the trial (2026-12-29, Canada V186)

Nine made-up households in nine provinces, on the 2026 and 2027 amounts: 162 returns, against TaxTips' calculator (level B, written by a retired accountant and spouse).
The scripts in `outside-check/canada/` are those of the larger check that followed (`2026-12-29-canada-tax-check.md`). The planner was not changed.

**Result.** 124 of 162 agree within $2 (2026: 65 of 81; 2027: 59 of 81). That covers pensions, the age and pension credits, RRSP draws, dividends, gains, medical expenses and the OAS recovery
tax. Every other cell is explained below.

| # | Difference | Size | Who is right |
|---|---|---|---|
| 1 | British Columbia, 2027: TaxTips uses a basic amount of 32,000, the planner 13,216 | $1,052 a return, eight cells | The planner: the CRA's guide (T4127, 124th edition) holds BC's credits at their 2026 levels |
| 2 | A spouse's unused age and pension amounts are not passed on (Schedule 2; a gap the planner lists as small) | $653 to $1,649 a year for a couple with 71,000 and 23,000 of income, before pension splitting | TaxTips. Splitting shrinks it; its size in whole plans is not measured |
| 3 | Manitoba's family tax benefit (Schedule MB428-A) is missing | $193 for a single person of 70 with 26,000 (another $48 comes from a second Manitoba credit, not traced) | TaxTips, by the 2025 form: 2,065, plus 2,065 at 65, less 9% of net income |
| 4 | New Brunswick's low-income reduction: the 2026 row holds the 2025 form's amounts, so 2027's estimate is a year short too. Newfoundland's row holds its 2025 form's amounts as well | $29 to $46 | TaxTips' 289 equals the 2025 amounts raised by the 2026 index (802 to 818) |
| 5 | Minimum tax in Ontario: the surtax on the added tax is left out | $3,223 on a gain of 900,000 | TaxTips, by the CRA's Worksheet ON428, line 72 |
| 6 | Minimum tax in BC and Newfoundland: the 2025 forms' rates (34.9%, 60%) are used for 2026 | $1,191 and $491 on the same gain | Probably TaxTips: its answers fit the province's lowest rate over the federal 14% (40%, 62.1%); 34.9% and 60% are the same sum at 14.5%. The 2026 forms are not out. Corrected in V214 from the two laws |
| 7 | Prince Edward Island's low-income reduction at 70 | $132 | The planner on the 250 for age, which is on the 2025 form; TaxTips seems to leave it out. Its base amount (22,650 in 2025) is to be checked for 2026 |

**Caution.** The planner's age, pension and spouse amounts for some provinces were first taken from TaxTips' tables, so agreement there checks the arithmetic, not the amount. Step 2 of the plan
(the official pages) has since settled it: they match.

**The other programs.** T4127 Engine, SRD and SRPP: not tried, the session did not allow installing them. TaxTips makes T4127 Engine unnecessary and covers Quebec on a second page (not tried yet), so SRD
and SRPP matter only for GIS, CPP and QPP. RetireePlan is MIT-licensed TypeScript that runs on one's own computer; its code has not been read, so whether it can check whole plans is open.

**What this changes in the plan.** Step 3 can run full returns by the hundred in every province instead of three a province, and needs no time from the owner's browser.
