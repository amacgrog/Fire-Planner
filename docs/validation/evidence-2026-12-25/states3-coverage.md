# states3 coverage

Method: planner `stateIncomeTax` called directly (no federal SALT artifact) on 1,121 households: 43 new templates per income-tax state (10 for WA, 3 for each no-tax state) plus the 24 earlier ones. Compared with PolicyEngine 2026. For 14 states (NJ NM ND OH OK PA RI SC UT VT VA WA WV WI) `law.py` rebuilds the tax twice: with the planner's behaviour (matches the planner within $1.50 in every case but one $5 NM case) and with my reading of the law. Many of the "law" figures are PolicyEngine's, so agreement there is not independent proof.

| State | Cases | Planner vs PolicyEngine over $25 | Still over $25 after the listed causes | Cause of the rest |
|---|---|---|---|---|
| NH SD TN TX WY | 3 each | 0 | 0 | No tax confirmed ($0) |
| NC | 67 | 0 | 0 | |
| ND | 67 | 3 | 0 | |
| NY | 67 | 6 | not rebuilt | EITC, household and property tax credits, by component |
| OR | 67 | 21 | not rebuilt | Premium tax credit, federal AGI cap, itemizing, low-income credits; kids_hi (-142) sits exactly on the $270,000 step |
| NJ | 67 | 29 | 15 | Medical deduction (checked in 7), EITC, $50 credit for low-income 65+ |
| NM | 67 | 9 | 2 | Low-income credits |
| OH | 67 | 41 | 0 | |
| OK | 67 | 27 | 1 | Low-income credits |
| PA | 67 | 8 | 0 | |
| RI | 67 | 14 | 1 | Age 66 test (PolicyEngine) |
| SC | 67 | 45 | 0 | |
| UT | 67 | 8 | 0 | |
| VT | 67 | 47 | 5 | EITC, renter credit |
| VA | 67 | 35 | 0 | |
| WA | 34 | 6 | 0 | |
| WV | 67 | 29 | 0 | |
| WI | 67 | 48 | 22 | Medicare premium subtraction (checked in 8), homestead credit and EITC |

Engine runs: PA and NJ, traditional against Roth 401(k) and IRA, one worker. Later years: UT (0, 10, 20, 30), VT and OR (0, 20).

## Not checked
- State sites were mostly blocked: brackets and amounts rest on search excerpts and PolicyEngine parameters. Read in full: PA, OK, WV, VT, VA and NJ regulations at Cornell.
- NY: recapture of lower brackets at high income and the $20,000 pension exclusion were compared with PolicyEngine only.
- OR and NY were not rebuilt independently.
- Indexing of the other 13 income-tax states over time; one-off years (conversions, inherited accounts), self-employment, survivors, separate filers before marriage.
- Local taxes, military and public pensions, blind and disabled rules, short-term gains.
- WV: the $8,000 rule against the actual 2026 form; VA: the actual Form 760 worksheet.
