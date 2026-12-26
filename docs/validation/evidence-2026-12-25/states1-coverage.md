# states1 coverage (AL AK AZ AR CA CO CT DE DC FL GA HI ID IL)
Repo HEAD eb98e1b1, read only.
- Old comparison: 24 households per state against PolicyEngine (no children, property tax or rent). Reviewed by state.
- New comparison: 45 per state, 630 in all (hh.json, fp.json, pe.json). Children 3/10, property tax, rent, low income, early retirees 40-58, 65+ pension/IRA/investment only, older spouse, 16 random.
- law.py: independent Python copy of each planner rule (13 states, not CT): 585 of 585 match the planner within $1. Each correction is then switched on one at a time (one.py) and all together (cmp.py, resid.py).
- Within $25 of PolicyEngine, planner -> after corrections, of 45: AL 9->38, AZ 16->43, AR 8->24, CA 8->43, CO 38->42, CT 44, DE 26->39, DC 0->0 (26 match once two PolicyEngine differences and unmodeled credits are taken out), GA 29->43, HI 20->33, ID 2->44, IL 42->44, AK 45, FL 45.
- What is left was attributed to named causes: unmodeled credits (computed from PolicyEngine's own credit amounts) and state itemized deductions / Alabama net investment income tax (attributed by pattern and size, not recomputed line by line). About 20 Arkansas residuals of $26-273 are of the second kind.
- Rates, brackets, standard deduction, exemptions, credits, Social Security, retirement exclusions and ages, gains, federal conformity: compared with PolicyEngine parameters for each state; primary text read only for California 2026 and Idaho 2025. Other states: search excerpts, code or memory, as marked in findings.json.
- AK, FL: planner 0 and PolicyEngine 0 in all 69 households each; no statute read.
## Not covered
Official booklets of AL, AZ, AR, CO, CT, DE, DC, GA, HI, IL (sites refused). Years after 2026 except enacted schedules noted. Local taxes, part-year residents, military/public pensions, inherited accounts, mortgage interest, self-employment, head of household beyond one household per state, premium-paying pre-65 households. Connecticut Social Security formula details. Idaho 2026 indexed band.
