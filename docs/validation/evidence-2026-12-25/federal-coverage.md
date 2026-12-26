# Federal audit coverage (2026, seed 77003311; ACA seed 88112211)
## Compared with both PolicyEngine 2.273 and Tax-Calculator 6.9.1: 3,480 fresh households
mfj 720, single 720, hoh 720, qss 720, two single filers 600. Income 0 to over 2M. Income tax + NIIT + Additional Medicare + SE tax.
Excluded from both outside totals (planner does not model): EITC, saver's credit, elderly credit.
- Edge cases ($1 either side of every bracket, gain band, SS base and 85% cap, senior start and end, NIIT, SALT cap/phase-down start/floor, child phase-out): 480 households, counts per set in cmp.out.
- PolicyEngine within $1: 3,404 raw; 3,445 with AMT set aside. Tax-Calculator within $1: 3,186 raw; 3,226 with AMT aside (its remaining gaps: smoothed child phase-out, ACTC claiming model, QBI $400 minimum for a fully phased-out service business; PolicyEngine and the planner agree there).
- Within $1 of at least one: 3,411 raw, 3,452 with AMT aside. The last 28: 16 itemizers (IRC 68, some with an AMT interplay), 8 gains-worksheet minimum, 4 three-child refund rule.
- 1,592 households with no children or self-employment: 1,578 match both engines, the other 14 are the above.
- Largest difference: planner 34,031 too low (AMT). Without AMT: 3,559 too low (AMT-driven itemizing choice), 161 too high.
- Payroll: SE tax (363 households) and Additional Medicare match to under one cent.
## Later years
law.mjs, an independent calculator written from the statutes: 2,589 households x 2026, 2027, 2028, 2029, 2030, 2036, 2046, 2060 = 20,712; all match but one (500, fed-9). So brackets, standard deduction, 65+ add-on, gain bands, CTC 2,200/1,700 index; SS bases, NIIT, CTC phase-out, ODC, $6,000 senior deduction do not; SALT table and senior deduction end on time. Tax-Calculator's own indexed flags agree.
Not indexed but should be: IRMAA dollars (fed-1).
## Constants read against primary sources (all match)
Rev. Proc. 2025-32: brackets x3, standard deduction, 65+ add-ons, gain bands, CTC/ACTC, QBI thresholds. Notice 2025-67: 24,500; 8,000; 11,250; 72,000; 360,000; 150,000; 7,500; 1,100; IRA ranges. Rev. Proc. 2025-25 ACA table. IRC 36B enhanced table. CMS IRMAA lines and Part B+D sums. IRC 151(d)(5)(C), 24(h), 68, 55, 1395r. Single Life table 0-120 and Uniform table 72-100.
Not read at source: SS wage base 184,500 (ssa.gov refused; both engines use it), HHS poverty amounts (site blocked).
## Other checks
- ACA: 1,632 households, all states, against PolicyEngine: 1,438 within $25 (1,091 within $1; Form 8962 truncation is disclosed). Rest: 45 AK/HI (fed-2), 25 BHP states (fed-5), 120 mostly children's or state-extended Medicaid and the 138% line on the newer poverty figure, 4 rounding of 26-34 dollars.
- IRMAA tier edges: 38 checks, 0 wrong; two-year lookback in a whole projection: right year, right tier (but 2026 dollars).
- W-2 contributions: 4,000 random against an independent formula, 0 wrong (ages 49,50,59,60,63,64; 415(c) order; Roth catch-up line; mega backdoor). IRA phase-out: 4,060 points, 0 wrong; three in whole projections, right.
- SE tax 6 hand cases, Solo 401(k) 5, SE+QBI+162(l) one whole projection to the cent.
- 10% penalty, Rule of 55 (55 and 54), 72(t) RMD method 10 years, IRA 40% basis, Roth ordering with a conversion: whole projections match hand arithmetic.
- Filing status after a death (mfj, qss two years, single): right.
## Not checked
IRMAA appeal amounts in a run (event rule read only); backdoor Roth in a run; 162(l) with ACA circularity; state tax inside SALT beyond reading; home-sale exclusion; inherited accounts; NIIT active-business flag; HSA (no input); Medicaid 2027 work rule beyond reading; Roth IRA income limits are disclosed as not modeled.
Edge households used wages/IRA/pension/SS mixes; AMT preference items (stock options) not relevant to inputs.
