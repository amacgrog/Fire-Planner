# Coverage: projection (US year-by-year mechanics)
Method: own formulas from the law or the page's method text, compared with engine rows/trace. Single-feature households, Texas unless noted. Tax and FICA were read from the row (other auditors' area).

| Item | How | Compared values | Result |
|---|---|---|---|
| Money conservation, Projection view (cliff plan and conversions in some) | cons.mjs, 8,000 random households, 8 states | 343,899 years (4,327 first years skipped: day-one bonds not visible) | 117 leaks in 55 households, all in negative-return plans; with finding 2 clamped in memory, 0 of 259,288 years (first 6,000 households, 82 leaks before) |
| Money conservation, historical bucket mode | hist.mjs, 400 households, 2,382 runs | 93,489 years | 19 leaks in 11 households, all finding 2; 0 with an in-memory clamp |
| Expense parts add up; no negative or non-finite balance | cons.mjs | same years | no failure |
| Mortgage, extra principal, part-year start, home growth, property tax, insurance, maintenance | recomp.mjs, 150 | 10,800 | match |
| Fixed loans (current, future, start month, extra) / revolving debt | recomp.mjs, 200 / 200 | 17,640 / 14,400 | match |
| Rent then buy (market/budget price, buy month, cash or loan) | recomp.mjs, 150 | 7,422 | match except 35 cash purchases: planner charges no closing costs (convention, not a bug finding). Home equity with a buy month not compared |
| RMD start and amount, two partners, to 100 | recomp.mjs | 651 | match |
| RMD 101-110 | recomp.mjs | 210 | all differ: finding 3 |
| Withdrawal timing start/mid/end | recomp.mjs, spending from one account | 722 | match |
| Brokerage basis, dividends, gain share | recomp.mjs, 100 | 10,590 | match |
| Own Social Security factor 62-70, benefit cut | recomp.mjs | 2,925 | match |
| Spousal excess | recomp.mjs, 300 couples | 9,524 | 1,366 differ: finding 1; the rest match |
| Survivor benefit, SSA rules incl. widow's limit | recomp2.mjs, up to 400 couples | 9,512 | match |
| Survivor spending share, pension, benefits as entered | recomp2.mjs, 150 | 12,150 | match |
| Pension, long-term care, medical inflation | recomp.mjs, 60 | 6,480 | match |
| Pay growth, contributions, catch-ups, match, profit sharing (single, W-2) | recomp2.mjs, 400 | 16,000 | match except 38 values where low pay caps the catch-up: a different reading of "percent of the limit", not a finding; finding 4 found separately |
| Surplus routing to cash then brokerage | recomp2.mjs, 200 | 4,000 | match |
| "Not earned" income streams with months | recomp2.mjs | 7,164 | match |
| Lumps, extra expenses, spending changes | recomp2.mjs, 200 | 21,600 | match |
| Inherited 10-year and life-expectancy draws (heir alive throughout) | recomp2.mjs, 200 | 7,547 | match |
| Other assets: value, purchase, carry, sale, gain (no months, no loan) | recomp2.mjs, 200 | 36,000 | match |
| Guardrails | recomp2.mjs, 100 | 3,247 | match |
| 72(t), one IRA | recomp2.mjs, 60 | 2,898 | match |
| Roth ordering, conversion seasoning, 10% | recomp2.mjs, recomp3.mjs | 746 | match |
| Start month (first-year shares) | recomp3.mjs, 100 | 600 | match |
| Bond build, hold, glide, net sizing; smooth withdrawals | bond.mjs, 8 plans, 22 years each | read by eye | consistent with page text; the taxable/traditional split of smooth withdrawals was not recomputed |
| Bucket rule: no stock sold in a down year while cash or bonds remain (trigger 0) | buck3.mjs | 8,160 down years | no violation |

## Not checked
Partner B's side of contributions, mega backdoor, backdoor, self-employment contributions; unemployment benefit and income changes beyond conservation; W-2/self streams' contributions; loans tied to an asset and asset buy/sell months beyond conservation; successor of a life-expectancy inherited account; bridge bonds, refill cap and bond split amounts beyond conservation; drawdown trigger; Monte Carlo path building; market scenarios run directly; widowed single person's quotes; the size of the Roth conversion and the cliff plan's choices; Canada.
Conservation takes the row's timing adjustment and employer money as given; those were checked separately only in the simple cases above.

## Sources
Read: 42 USC 402(k)(3)(A) and (w); 20 CFR 404.333, 404.407; 26 CFR 1.401(a)(9)-9; 26 USC 401(a)(9)(C), 219(b), 1014. Search excerpt only: POMS RS 00615.694 (the SSA site refused the connection). From memory: claim-age and survivor factors, the Single Life Table, 2026 contribution limits, Roth ordering, birth-year rule for 73/75.
