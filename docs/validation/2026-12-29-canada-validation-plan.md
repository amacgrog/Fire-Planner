# Checking the Canadian planner: the plan (2026-12-29)

Written at the owner's request (to-do 13). Step 1 was run in part (`2026-12-29-canada-trial.md`), then steps 2 and 3 (`2026-12-29-canada-tax-check.md`) step 5 (`2026-12-29-canada-benefits-check.md`) step 4 (`2026-12-29-canada-pensions-check.md`) step 6 (`2026-12-29-canada-brute-force.md`) and step 7 (`2026-12-29-canada-whole-plans.md`). Before that, Canada's tax, benefits and whole plans had not been compared with outside software; what exists
is the planner's own tests, the worked examples of the CRA's 2026 payroll guides (nine provinces, pay only), and figures read on official pages.

## What there is to compare with

| Source | Covers | Limits | Use |
|---|---|---|---|
| T4127 Engine 0.1.0 (Python, by someone else) | 2026 payroll tax, CPP and EI, twelve provinces and territories | no Quebec provincial tax; no age, pension, dividend or gain rules | brackets, basic amounts, surtax and health premium on many incomes |
| SRD 1.3.0 and SRPP 0.7.0 (a Montreal university chair) | whole returns, OAS and GIS, family benefits, Quebec and Ontario; CPP and QPP | last amounts are 2022's | the rules, with the planner's 2026 amounts put into it, or 2022's put into ours |
| PolicyEngine Canada 0.99.2 | the CRA's side to 2025, some provincial credits | most provincial amounts stop at 2022 or 2023; Prince Edward Island and Newfoundland have one and four parameter files | the rules of single benefits, one by one |
| TaxTips calculator (web page) | 2026 and 2027, every province (Quebec on its own page), OAS recovery tax, pension splitting, minimum tax | not every credit; its content is under copyright, so only differences are recorded | full returns in every province |
| Government calculators (Revenu Québec, CRA benefits, the OAS estimator) | the state's own answer | a browser, one household at a time | GIS, child benefits, Quebec |
| RetireePlan (open source) | by its page's excerpt: CPP/QPP, OAS and GIS, RRIF minimums, meltdown | read and run in step 7 (MIT licence): 2024 brackets that never rise, no GIS, no credits by age | not usable; Open Retire CA was used in its place |

So no single program does for Canada what PolicyEngine did for the US. **A program whose amounts we fill in ourselves checks the rules, not the amounts**: those need the official page.
Every result row says which of the two it checked.

## The work, in order

1. **Set-up and trial.** Install the first three outside the repository and run a few households in each. Decide per program: usable or not. Read RetireePlan's code and licence.
2. **The amounts.** Every 2026 and 2027 figure in `year-tables.js`, `province-rules.js` and `benefit-rules.js` against the CRA's own tables and the provinces' pages. This also closes
   what is left in `../canada-figures-to-check.md` where a page now exists.
3. **Federal and provincial tax.** About 960 made-up households, 24 in each of ten provinces for four kinds (working, retired early, pension age, mixed), singles and couples:
   - pay only: T4127 Engine, nine provinces;
   - full returns in Quebec and Ontario: SRD, both ways of filling in amounts;
   - full returns elsewhere: TaxTips, which a script can fill in.
4. **Retirement rules, each on its own.** OAS recovery tax, GIS and the Allowances, pension splitting, dividends and gains, the minimum tax, CPP and QPP start ages, the survivor's pension,
   RRIF and LIF minimums and maximums. Official worked examples first, then SRD and SRPP.
5. **Benefits.** GIS, the Canada Child Benefit and the provincial programs, against PolicyEngine's rules and the government calculators. Low-income retirees matter most: GIS takes back
   50 cents or more of each dollar, so an error there changes the advice.
6. **Money conservation and brute force.** The US checks run on the Canadian engine: thousands of random households, no money leaking, spending room, retirement age, claiming age and the
   plan search against trying every choice.
7. **Whole plans.** Eight households, 30 years or more, against RetireePlan if step 1 allows it; if not, against a separate small model written for the check (level C, and said so).
8. **Write-up.** A Canada table in `README.md` here, the help's validation pages, corrections in their own pull requests, and the good comparisons frozen as tests.

After steps 1 to 3 we know whether the tax is sound; that is the first point to stop and report. Steps 4 and 5 are where errors are most likely, since those rules are the least covered so far.

## What it needs from the owner

- **A browser session** (Chrome, about an hour) for the government calculators, for steps 4 and 5. Everything else can be done without it.
- **A decision when an error is found:** as with the US, report first, then correct in a separate pull request.

## Known limits before starting

- Full returns outside Quebec and Ontario rest on one program, TaxTips.
- 2027: TaxTips has it, with at least one wrong amount (British Columbia); the published pages decide.
- The planner's own list of simplifications (`../next-batches-plan.md`, "Open items: Canada simplifications") is not re-argued; a gap it explains is counted as explained.
