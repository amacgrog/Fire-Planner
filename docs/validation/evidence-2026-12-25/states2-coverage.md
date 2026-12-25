# states2 coverage (tax year 2026)
Cases: 14 taxing states x 51 households = 714 (24 from the first review, 27 new); Nevada 24, first review only. State tax measured by calling stateIncomeTax directly with local tax off, against PolicyEngine state_income_tax. Files: old.json, new.json, pe2.json, expl.py (hand replica).
New households: children 3 and 10 (low, middle, high income), single parent, rent, property tax, low income, ages 40-58 on 401(k)/IRA, 65+ pension vs IRA only, one spouse older, gains-only, $400k and $1.3M.
| State | Result |
|---|---|
| MA | rate, exemptions, child credit, surtax match; gaps in findings |
| IN | state part exact on first 24; county part is 1.77% of state taxable income (arithmetic checked, average NOT checked against Departmental Notice #1) |
| IA | matches; $36 low-income 65+ case disclosed |
| KS KY | base rules match; findings |
| LA | within $2; $12,500 deduction and age 65 exclusion seen in the 2025 IT-540 (read) |
| ME MD MI MN MO MT NE | base brackets match; findings |
| MS | rates, 2027+ schedule match PolicyEngine; early-withdrawal rule read; planner right |
| NV | no tax, exact |
Rate schedules after 2026 compared with PolicyEngine: IN 2.9%, NE 3.99%, MS 3.75%/3.5%/3.25% agree; ME standard deduction missing. Ballot results (search excerpts): MO amendments 5 and 7 failed; no MA rate cut.
After applying the listed causes, 659 of 714 cases agree within $25. The other 55: 14 MS (PolicyEngine wrong, or rent/property tax and pension-split effects), 18 MO (premium subtraction, not in the replica), 7 MD (exemption phase-out, EITC; one, single 45 with a small 401(k) draw, 349 vs 0, NOT explained), 4 MN (marriage credit, EITC), 6 ME (4 under $70; $400k by 211 and $1.3M by 758 NOT explained), 3 MA (low-income rules, $80 at $1.3M not explained), 1 each IA, MI, KY (IA and MI explained; KY 66/64: the pension is exempt, so the second deduction is worth nothing and the planner is right).
EITC and property-tax/renter credit components were removed using PolicyEngine's own amounts, not recomputed.
## Not checked
- Maine and Michigan pages by me (maine.gov and michigan.gov refuse); Maine rests on form excerpts.
- MD and IN average county rates against population data; county brackets; local EITC/poverty credit; county senior rules.
- Partner B as pension or IRA owner; inherited accounts; self-employment; married filing separately; surviving spouse; part-year.
- Years after 2026 beyond the rate schedules; indexing assumptions.
- PolicyEngine and the planner agreeing on a common error: base brackets were compared with official text only for MN, NE, MO, LA (part) and KS (part).
