# How we know the numbers are right

The register of every check of the planners' results: what was checked, against what, the result, and what is still open. Update it in the
same commit as a new check, and mark a row stale when the code or the tax year behind it changes.

**In one line (2026-12-31, US V346):** ordinary US federal tax, on the amounts of 2026 and 2027, and the year-by-year arithmetic are well checked; eleven simple whole plans agree
with two planners written by other people, apart from named causes, and seven with fixed Roth conversions or real market years agree with one of
them, but for one with very large conversions (3.2%, explained); twelve harder plans that combine conversions, deaths, surcharges and state tax
end within 2.4% as they stand and within 0.2% once known differences of rules are lined up;
state tax is an estimate (77% of 960 households within $5 of one outside program, 89% within $100, every gap with a named cause; about the same on 2027 amounts); the health insurance cost of low-income early retirees from 2027 was too high and is corrected (US V335); success rates rest on markets like those of the US record; Canadian income tax agrees with one outside calculator on 849 of 960 returns (Canada V192); Canadian benefits match the government's tables and pages, with five gaps named; the CPP, the RRIF minimum and the LIF tables that could be opened match theirs, and Quebec's survivor's pension follows Quebec's Act since V192, with no official example to test it; twelve Canadian whole plans agree with another free planner within about 1% in every year once known differences of rules are lined up, and three of our own rules were corrected (Canada V191). Pages that refused are in `blocked-pages.md`.

## How strong is a check

| Level | Meaning |
|---|---|
| A | A person with the relevant training, or an official worked example or form |
| B | Independent software or data written by someone else (PolicyEngine, Tax-Calculator, Shiller's data) |
| C | A second calculation written for the check, from the law, by the same kind of AI that wrote the planner |
| D | The planner's own tests |

A level C check finds slips, not a misunderstanding both sides share. No US area is level A as a whole; single rules that are stand in their own table below. In the Canadian table, level A covers published amounts and tables, not whole returns or plans.

## What has been checked (US)

Version is the one the check ran on. Rows marked V334 were run on 2026-12-29, on the 2026 and the 2027 amounts unless the row says otherwise:
`2026-12-29-rerun-2027.md` has the details, the causes and what was not run again. Rows marked V327 or V331 were run on 2026-12-28 on the 2026 amounts. The few
rows still marked V274 or V298 are due again (to-do 12). The Date column is when the check ran (two dates: in two parts); the help pages show it, and the newest one as the most recent check.
Rows marked "frozen" are also held by `tests/unit/us/outside-answers.test.js` on every change. Details, causes and what
each mismatch means: `2026-12-25-veracity-checks.md` ("the report" below).

| Area | Against | Level | Version | Result | Weak point | Date |
|---|---|---|---|---|---|---|
| Federal income tax, 2026 and 2027 | PolicyEngine 2.273.0 (2027: 2.276.19) and Tax-Calculator 6.9.1, 1,224 households | B | V334, frozen | all within $1, in both years | adults only, no itemizing; Tax-Calculator has no published 2027 amounts, so they were put in | 2026-12-29 |
| Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included | the same two, 3,480 households | B | V334, frozen | 3,466 within $1 of one of them, 3,465 on 2027 amounts; 2 of the rest are $1,636 to $2,380 too high | where the two disagree, one of them may be right by chance | 2026-12-29 |
| Federal tax in later years | a calculator written from the statute, 20,712 cases for a plan starting in 2026 and again in 2027 | C | V334 | 20,711 match in each | the law as read by an AI, partly from memory | 2026-12-29 |
| Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties | hand figures and formulas | C | V334 for contributions, IRA deduction, self-employment tax and required withdrawals; V298 for surcharges and penalties | 0 wrong; the 2027 surcharge lines equal the CMS fact sheet | same | 2026-12-25, 2026-12-29 |
| State income tax | PolicyEngine 2.273.0, 960 households in 39 states and DC, a couple's investments half each on both sides (Maryland, Indiana and the nine states without a tax on this income left out) | B | V346, frozen | On 2027 amounts (PolicyEngine 2.276.19) 70%, 88%, 99% where the planner's and PolicyEngine's amounts of seven states are both held at 2026 (61%, 85%, 99% with PolicyEngine's forecasts). On 2026 amounts: 77% within $5, 89% within $100, 98% within $500 (76%, 88%, 97% before Rhode Island and Colorado in V346; 72%, 85%, 96% before New Jersey, Vermont and Virginia were corrected in V336; 71%, 83%, 95% before Maine in V333); all 24 within $5 in AZ, CO, CT, DE, GA, KY, LA, MI, NC, ND, NM, NY, OK, PA, RI, VA, VT, within $100 in CA, IA, KS, ME, MT, NE, UT; the other 16 have named causes, which close every gap to $5 in these 960 (`state-causes.mjs`) and 141 of 144 in new households; most too low: DC. RI and CO also agree within $1 in 128 more households made around the two thresholds, of 2026 (2026-12-31). Status per state: `2026-12-28-state-tax-by-state.md` | rests on one outside program; most of the laws behind the causes were compared with the states' own pages (`2026-12-28-state-tax-official-pages.md`), mostly for 2025; that found one more gap, Roth conversions in Maine (corrected in V333); high earners who itemize are off in more states (VA, OK, GA: they must itemize there too; MO: too high, they may choose) | 2026-12-29, 2026-12-31 |
| Spouses taxed separately on one state return (AR, DC, DE, KY, MS, MO) | PolicyEngine, 72 couples, investments half each | B | V334, frozen | 41 of the 48 in KY, MS, DE and MO within $5 (all 12 in Delaware, 7 before V300) in both years, 18 of the 24 in DC and AR within $100 (2026) | the law was read in excerpts for five of the six; these couples are part of the row above | 2026-12-29 |
| State tax in single years of whole plans | PolicyEngine, 294 household-years in CA, GA, IL, MN, NC, NY, PA | B | V334 | 290 within $5, worst $123; on 2027 amounts 251, where PolicyEngine forecasts those of California and Illinois; federal 294 of 294 | seven states | 2026-12-29 |
| Health insurance credit | PolicyEngine, 1,632 households | B | V334, frozen | 2027: 1,526 within $25 (V335; 1,269 before, when the planner read the Medicaid work rule too strictly for 257), 50 just above its Medicaid line pay $353 to $1,446, and 56 are Basic Health Program states, Alaska and rounding. 2026: 1,533 within $25; the rest: 52 with Medicaid in the household, 25 Basic Health Program, 18 Alaska and Hawaii, 4 rounding | one outside program. The 1,460 published before counted 84 households whose children alone are on Medicaid as paying nothing; that was the comparison's error | 2026-12-29 |
| Money conservation | 8,100 random households, about 348,000 years, and 83,971 years of past markets, starting in 2026 and in 2027 | C | V334 | no leak, and no "not a number" | an error that keeps the total does not show | 2026-12-29 |
| Housing, loans, pay, Social Security, withdrawals, inherited accounts | formulas written for the check, for a plan starting in 2026 and in 2027 | C | V334 | match, but no closing costs on a home bought in cash (a convention) | see `evidence-2026-12-25/projection-coverage.md` | 2026-12-29 |
| The fixes of V275 to V298 | hand figures, 22 checks, and the rows above | C | V334 | no fix found wrong | Nebraska's cap and separate filing rest on the audit's reading of the law | 2026-12-29 |
| Pay, rent and housing costs on a path's inflation | the same plan typed in at that inflation | C | V334 | equal in every year | two households | 2026-12-29 |
| Balances in today's dollars | 1,668 figures read in the page (tiles, table, export, report) | C | V334 | none wrong | chart, tooltips and comparison by reading the code | 2026-12-29 |
| **Whole plans** | Owl 2026.11.19 and RetireGolden 0.6.0, eleven households, year by year, Texas | B | V334, frozen against Owl (ten end balances) | Owl: ten within 0.5% at the end, one running out at the same age; RetireGolden: eight within 2.2%, two apart by its own rules (11% and 15%), one the same; causes named | money leaving on 1 January, not our default; no conversions, no bonds, steady returns | 2026-12-29 |
| Whole plans with Roth conversions | Owl, three plans with the same conversion fixed in both every year, Texas, steady returns; one of them early retired with the insurance credit | B | V327, frozen | ends 0.3% ($25,000 a year), 0.7% ($60,000) and 3.2% ($150,000) below Owl | Owl converts on 1 January and we in December, which explains part. The 3.2% comes from ages 69 and 70: Owl's January conversion empties the traditional account, so living costs come untaxed from the Roth; ours come from the traditional account first ($19,988 and $2,518 more tax, then 25 years of growth). How much to convert is not compared | 2026-12-28 |
| Whole plans in real market years | Owl, a single person from 1929, 1966 and 1982, and one plan with conversions from 1966, Texas | B | V327, frozen | within 0.3%; with conversions 0.8% below | all stocks: no bonds, so the bond reserve is not tested; three start years; money leaving on 1 January | 2026-12-28 |
| Whole plans with state tax | Owl, the eleven households in New York and in California | B | V327 | nineteen of the twenty plans that last within 0.7%; the large brokerage plan in New York ends 1.2% lower than Owl's, explained on 2026-12-29: 0.7 points are New York's take-back of its lower brackets, which Owl leaves out, the rest is how dividends of the year of a withdrawal are counted | two states | 2026-12-28 |
| Harder whole plans | Owl, twelve plans that combine conversions, a death, Medicare surcharges, the insurance credit, a pension, past markets and the tax of NY, PA, NC, AZ or TX (2026-12-29) | B | V334 against the same Owl figures, frozen | as they stand eleven end within 2.4% of Owl, ten of them within 1.2%, and one runs out at the same age; with known differences of rules lined up all eleven within 0.2%. Found an error, fixed in V334 / Canada V186: the cost basis fell with the market. The largest gap (2.3%) is North Carolina, whose lower rates by law Owl does not have. `2026-12-29-harder-whole-plans.md` | money leaving on 1 January; bonds only as a fixed mix at a steady return, not our reserve; some causes are read off the figures, not tested; the plan that runs out misses its last year by $451 | 2026-12-29 |
| Whole projection | a separate model, 3 retired Texas households, starting in 2026 and in 2027 | C | V334 | two within 0.3%; the third runs short at the same age | very few households | 2026-12-29 |
| Market history | Shiller's data, 66 start years, six spending levels | B | V334 | 0 to 2 start years differ at each level | stocks only | 2026-12-29 |
| The market history itself | its named source, NYU Stern's page (read 2026-12-29, V337); the copy of the same table inside Owl, and Shiller's price index | B | V327, V337 | NYU Stern: stocks and bonds equal in all 98 years, 2025 too. Owl's copy: bonds equal, stocks within 0.01 but 2025 (17.78 here, 17.72 there), inflation within 0.06; inflation within 0.03 of Shiller in every year | Owl's copy has the same source, so an error of the source would not show | 2026-12-28, 2026-12-29 |
| Success rates under other assumptions | the planner's own engine, two households, 1,500 paths (`mc-sensitivity.mjs`) | D | V327 | stocks 1, 2 and 3 points a year below the record: Monte Carlo 93%, 88%, 81%, 74% and 92%, 86%, 79%, 70%; blocks of 1 to 20 years instead of 5: 90% to 98% and 89% to 95% | not a check of correctness: it shows how much rests on the record repeating. Both with the default bond reserve. The entered return is not used in these rates, but any changed input draws new random paths, which can move Monte Carlo by a point or two. Since US V330 / Canada V183 both views show the rate for the plan on screen at 1, 2 and 3 points lower | 2026-12-28 |
| Bucket strategy and Monte Carlo | a separate copy of the method; 20,000 separate paths | C | V334, 2027 | start years that last: 0 to 2 apart; Monte Carlo within 1.4 points | balances with bonds differ, the copy does not trim the reserve as the planner does | 2026-12-29 |
| Spending room | brute force on the same engine, 164 households | C | V334, 2027 | match; in one household the shown room was up to $500 of $56,000 too much once typed in, because the conversion plan is chosen anew. Since V336 a background check runs the shown amount under its own plan and steps back when it fails | an engine error would not show | 2026-12-29 |
| Retirement age, optimizer, claiming age | brute force on the same engine | C | V334, 2027 for the optimizer (40 households); V298 for the ages | match | an engine error would not show | 2026-12-25, 2026-12-29 |
| Main page flows | real clicks and typing, computer and phone width | C | V298 | no page error, nothing hangs | no real phone, Safari, Firefox or screen reader | 2026-12-25 |
| Wording, example values, saved plans, files, accessibility | the first-user audit | C | V274; main fixes again on V296 | findings listed | stale: read again after the next change of texts | 2026-12-25 |
| Every audit finding | three reviewers trying to disprove it | C | V274 | 98 of 183 confirmed, 27 on behavior only, 9 deliberate, 6 overstated, 8 unsure, 35 not reached | | 2026-12-25 |
| Cliff plan | see `2026-12-20-cliff-plan-validation.md` | C | that file; its check passes again on V334 | that file | | 2026-12-20, 2026-12-29 |

## What has been checked (Canada)

Run on 2026-12-29 and 2026-12-30. The 960 returns were run again on V192, TaxTips' side included; V187 to V191 give the same tax on them, to the cent.

| Area | Against | Level | Version | Result | Weak point | Date |
|---|---|---|---|---|---|---|
| Canada: tax amounts and brackets | the CRA's forms TD1 and payroll formulas (T4127), 2026 and 2027 | A | V186 | 142 of 142 personal, age, pension and spouse amounts, and all brackets and rates, match; Ontario's low-income reduction was wrong (294, not 300), corrected in V187 | Quebec's own amounts are not in these documents; some low-income reductions of 2026 were not published | 2026-12-29 |
| Canada: income tax | TaxTips' calculators, 960 returns, 48 households in each of ten provinces for 2026 and 2027 | B | V192 | 849 within $5 (762 in V186, before the errors it found were corrected; 844 in V187); all of AB, SK, MB, NB and NS. Of the other 111: Quebec 55, British Columbia 40 (TaxTips' amount for 2027 is wrong), Prince Edward Island 8, Newfoundland and Labrador 6, Ontario 2. Quebec: 95 of 96 within $100; what is left is mostly the drug insurance premium. `2026-12-29-canada-tax-check.md` | one outside calculator; no children, pension splitting or self-employment; for some gaps it is open who is right | 2026-12-30 |
| Canada: CPP, QPP, OAS, RRIF and LIF | the governments' published amounts, tables and factors | A | V188, V189, V192 | start ages, the CPP survivor's pension, the RRIF minimum and the federal, Newfoundland and Manitoba LIF tables match. Quebec's survivor's pension with one's own was up to $4,012 a year too much, $2,402 too little; corrected in V192 from the Act (`2026-12-29-canada-official-pages.md`). Two smaller Quebec amounts were corrected in V189. The first RRIF minimum comes in the plan year of age 71, a year early when the birthday has passed. `2026-12-29-canada-pensions-check.md` | no official example of Quebec's rule; New Brunswick's LIF table could not be read, and those of ON, BC, AB and NS were compared at a few ages | 2026-12-29, 2026-12-30 |
| Canada: GIS and other benefits | ESDC's tables of 2026 and 2027, and the government pages, 30,000 random households | A | V187, V188 | GIS at most $34 a year apart; the others within $5 of a second version written from the pages; five gaps found, corrected in V188. `2026-12-29-canada-benefits-check.md` | the arithmetic of the second version is level C; the CRA's own calculator was tried on two families only (2026-12-29: equal within 2 cents a payment, `2026-12-29-remaining-official-pages.md`); the OAS estimator could not be opened | 2026-12-29 |
| Canada: money conservation | bookkeeping from each year's row, 11,200 random plans | C | V189 | 335,516 years at steady returns and 214,833 of past markets: no leak, but for one year $1.29 off. `2026-12-29-canada-brute-force.md` | an error that keeps the total does not show | 2026-12-29 |
| Canada: spending room, retirement age, start ages, plan search | brute force on the same engine | C | V189, V190 | room (640 plans), retirement age (103) and start ages (49) all match; the plan search missed up to 4.0% of the estate in 27 of 82, and with guardrails could hide a smaller estate, corrected in V190. `2026-12-29-canada-brute-force.md` | an engine error would not show | 2026-12-29 |
| Canada: whole plans | Open Retire CA, twelve households, 31 to 38 years | B | V190 to V192 | as they stand (V192) seven end within 5% of the plan's largest savings, two are 7% and 13% apart, three run out 3 to 5 years later here; with known differences of rules lined up, eleven within 0.42% in every year, one within 1.0%. Three rules of ours corrected in V191. `2026-12-29-canada-whole-plans.md` | Quebec's tax there is level C; money leaving on 1 January, not our default; no working years, home, bonds, children or changing markets; the lining up was not decided beforehand | 2026-12-29, 2026-12-30 |

## Corrected errors shown to users

What the trust page lists under "What checking found, and what we fixed". Not a full record of corrections: those are in the reports.

| Error | Size | Corrected in | Source |
|---|---|---|---|
| Medicare surcharges never grew | $20,000 to $31,000 over 30 years, in today's dollars, for a couple in the lowest tier | the audit fixes, V287 to V298 | `2026-12-25-audit-findings.md`, fed-1; held by `tests/unit/us/irmaa-magi.test.js` |
| Michigan: withdrawals before 59½ untaxed | about $48,000 in all to 59, in today's dollars: single, retiring at 45 on a 401(k), spending $55,000 a year | the audit fixes, V287 to V298 | `2026-12-25-first-user-trust-review.md`, item 2; `tests/unit/us/state-audit-2026.test.js` |
| Maine, Rhode Island, Colorado: deductions that shrink with income | up to $4,941, $1,971 and $1,474 a year in the 960 households | V333, V346 | `2026-12-28-state-tax-by-state.md` |
| The cost basis of a brokerage account fell with the market | mostly too much tax; with marketplace insurance it could flatter a plan | V334 / Canada V186 | `2026-12-29-harder-whole-plans.md`, finding 1 |
| Canadian income tax | 762, then 849 of 960 within $5 of TaxTips | Canada V187, V192 | `2026-12-29-canada-tax-check.md` |
| Quebec: a survivor's pension with one's own | up to $4,012 a year too much, $2,402 too little | Canada V192 | `2026-12-29-canada-pensions-check.md` |

## Read on the official page

| Rule | Page | Level | Result |
|---|---|---|---|
| Social Security: earnings test, one worked example, start ages, spouse | ssa.gov, links in `2026-12-29-remaining-official-pages.md` | A, for these figures only | equal before Social Security's rounding down to the dollar (2026-12-29) |
| Poverty guidelines 2026, Alaska and Hawaii too | [HHS](https://aspe.hhs.gov/topics/poverty-economic-mobility/poverty-guidelines) | A | equal (2026-12-29) |
| Delaware's deductions, credits and exclusions | the 2025 resident instructions, pages 5 to 8 and part of 9 | A, for these amounts only | equal; the rate table was not read (2026-12-29) |
| Canada: rules of BC, NB, NL, PE, SK, AB and Ontario's amount per child | the laws and official pages in `2026-12-29-remaining-official-pages.md` | A, for these rules only | four rules were wrong (New Brunswick's LIF maximum, Saskatchewan's credit, two in Newfoundland and Labrador) and are corrected in V194; the rest equal |
| Delaware's exclusion from 60 (V300) | [2025 resident instructions](https://revenuefiles.delaware.gov/2025/PITForms_Instructions/Instructions/PIT-RES_Instructions_2025-01.pdf), page 6, opened by the owner 2026-12-25 | A, for this rule only | interest, dividends and gains count, half each on joint accounts, $2,000 and pensions only under 60; the state's worked example ($12,500 + $4,500 = $17,000) is a test. Rental income and military pensions also count there and are not modeled |
| Taxable Social Security | [Publication 915 (2026)](https://www.irs.gov/pub/irs-pdf/p915.pdf), pages 4 to 15 | A, for these examples only | 5 examples match |
| Social Security claimed early: own, spouse, survivor; claimed late | [20 CFR 404.410](https://www.law.cornell.edu/cfr/text/20/404.410) and 404.313 | A, for these examples only | 3 match to the 10 cents. Late credits do not for people born before 1943 (the example: $19.60 a month too much), and no example covers later birth years |
| IRA deduction and Roth IRA income limits, limit of pay | [Publication 590-A (2025)](https://www.irs.gov/pub/irs-pdf/p590a.pdf), pages 10 to 59; 26 CFR 1.408A-3 | A, for these examples only | 6 match; one is printed $5 lower than its own rounding rule gives |
| Required withdrawals, inherited accounts, conversions with taxed money, the 10% tax | [Publication 590-B (2025)](https://www.irs.gov/pub/irs-pdf/p590b.pdf), pages 8 to 37; 26 CFR 1.408-8; Publication 575, page 28 | A, for these examples only | 8 match, the conversion only as a formula (a plan takes the already taxed share at the start of the year). A spouse more than ten years younger does not ($112 on $100,000: one table for everyone, on purpose); two examples contradict their own document |
| Order of draws from a Roth IRA and a Roth 401(k) | [26 CFR 1.408A-6](https://www.law.cornell.edu/cfr/text/26/1.408A-6), A-10; 1.402A-1; Form 5329 instructions (2026), page 4 | A, for these examples only | 9 match |
| Additional Medicare Tax and Net Investment Income Tax | [Form 8959 instructions (2026)](https://www.irs.gov/pub/irs-pdf/i8959.pdf), pages 2 to 4; 26 CFR 1.1411-2 | A, for these examples only | 6 match; filing separately not covered |
| Deduction for business income | [26 CFR 1.199A-1](https://www.law.cornell.edu/cfr/text/26/1.199A-1), (c)(3) and (d)(4) | A, for these examples only | 4 match; the phase-out range is not covered |
| Premium tax credit, percentages of 2021 to 2025 | [Form 8962 instructions (2025)](https://www.irs.gov/pub/irs-pdf/i8962.pdf), page 21; Publication 974, pages 24 to 63; 26 CFR 1.36B-2 | A, for these examples only | 3 match; two are $6 apart, because the form rounds its percentage. The percentages from 2026 on are not covered |
| Self-employed contribution rate; child tax credit age | [Publication 560 (2025)](https://www.irs.gov/pub/irs-pdf/p560.pdf), pages 38 to 41; Schedule 8812 instructions (2026), page 2 | A, for these examples only | 2 match (all 25 rates of the table); one is $63 apart, because the worksheet rounds the rate |

The rows on federal rules were read on 2026-12-28 and are tests (`tests/unit/us/official-examples.test.js`): 54 examples, 46 match at the document's
rounding, 8 do not, each named in `2026-12-28-official-examples.md` with the examples that could not be used. They test single rules with the
example's own amounts, mostly not a whole plan nor the planner's amounts for a year.

## Still to do, in order

| # | Check | Why | Who |
|---|---|---|---|
| 1 | Decide on the report's open findings: 4, 5, 6 and 8 | all small or rare; 1, 3 and 7 are fixed, and 2 (California's amounts of 2025) went with the 2027 refresh | the owner, then a session |
| 2 | Open the official state pages listed in `2026-12-25-audit-fixes.md`, except Delaware's exclusion from 60, read on 2026-12-25 | those rules rest on excerpts or secondary sources | a person with a browser |
| 3 | Enter the eleven households of `2026-12-25-household-sheet.md` in one or two paid planners | the outside planners so far are free ones, whose own checking we do not know | a person |
| 4 | A tax professional reads five to ten sample years | the only way past "AI checked AI" | a person |
| 5 | Whole plans with the bond reserve and at the default withdrawal timing against another planner; combinations of the rest are compared since 2026-12-29 | no free program tried holds either; a paid planner (3) may | a person |
| 6 | Official examples, what is left: decide on late credits for people born before 1943; read again when the IRS prints its documents for 2026 | 46 of 54 are matched since 2026-12-28; ssa.gov was read in the owner's browser on 2026-12-29, and most IRS documents were still for 2025, whose amounts the planner does not have | the owner, then a session |
| 7 | Areas no one checked: self-employed contributions in whole plans, bond building, survivors in the retirement answers, state tax in later years beyond seven states, conversion sizing | gaps named by the auditors | a session |
| 10 | Five first-time users on their own phones | tests whether the answer is understood, not only right | people |
| 12 | Rerun what the run of 2026-12-29 left out: retirement and claiming ages, surcharges and penalties, page flows, wording; whole plans that start in 2027 once Owl has all the 2027 amounts; the 2027 state amounts as states publish them | those rows are for V274 or V298, and the Owl rows for 2026 | a session |
| 13 | Canada: tax, benefits, credits, whole plans, in the order of `2026-12-29-canada-validation-plan.md` | steps 1 to 3 run: amounts match the CRA's forms, 849 of 960 returns within $5 of TaxTips after the corrections of V187 and V192, each difference with a named cause (`2026-12-29-canada-tax-check.md`); step 5 run: GIS and the benefits match the government's tables and pages, five gaps found and corrected in V188 (`2026-12-29-canada-benefits-check.md`); step 4 run on V188: CPP, OAS and QPP start ages, the CPP survivor's pension, the RRIF minimum and three LIF tables match, the QPP survivor's pension with one's own is up to about $4,000 a year off (`2026-12-29-canada-pensions-check.md`; two smaller Quebec amounts were corrected in V189); step 6 run on V189: no money lost, and room, retirement age and start ages agree with brute force (level C), and the plan search with guardrails on, which could leave a smaller estate without saying so, was corrected in V190 (`2026-12-29-canada-brute-force.md`); step 7 run on V190: twelve whole plans against Open Retire CA (level B, Quebec's tax C), no arithmetic error, three rules corrected in V191: spare money and the TFSA, how a meltdown is spent, Ontario's two fixed brackets (`2026-12-29-canada-whole-plans.md`); open: an official example of the QPP rule; the governments' own calculators; whole plans with working years, a home, bonds or changing markets; the good comparisons are not frozen as tests yet | a session; about an hour of the owner's browser for the government calculators |
| 14 | Decide which state rules to add or correct, in the order of `2026-12-28-state-tax-official-pages.md`: Hawaii's ceiling on gains next (Rhode Island and Colorado were corrected in V346, Maine in V333; New Jersey, Vermont, Virginia and Louisiana's 2026 amount in V336) | what is left is mostly too high, so a plan looks worse than it is; too low are DC, Minnesota, Ohio, Illinois and West Virginia | the owner, then a session. A person should still open the New Jersey and Vermont pages (an AI session read them on 2026-12-28 and 2026-12-29) |

## Rules for a new check

1. Write down the version, date, what it was compared with, how many cases, the result and what it did not cover.
2. Save the script here, or in the evidence folder, so that someone else can rerun it.
3. Say how the source was seen: read, a search excerpt, another program's code, or memory.
4. Record findings that turned out wrong as well.
5. A claim shown to users must name a row above. When the row goes stale, the claim comes down. The claims are on the landing page and in the blank planner's welcome (`#setupChecked`, a copy of the verdict's sentence), in each planner's verdict (`#planVerdictChecked`) and "How this was checked" (`src/<country>/index.html`), and on the help's pages `trust` and `canada`.
6. After each tax-year change, rerun the level B rows before publishing.
7. A frozen outside answer is never taken from the planner. If a correction lowers a count, change the test's floor and the row here together.

## Files

- `2026-12-28-state-tax-by-state.md`: a status for each state's income tax, the cause of every gap, and what to fix first.
- `2026-12-28-state-tax-official-pages.md`: those causes on the states' own pages, with links: confirmed, wrong or still open.
- `2026-12-25-veracity-checks.md`: the checks of V298, the findings ranked, and what looked wrong but was not.
- `2026-12-25-household-sheet.md`: eleven households with our results, to enter by hand in another planner.
- `2026-12-25-first-user-trust-review.md`: the review, the ranked list, the owner's decisions and the draft text for users.
- `2026-12-25-audit-findings.md`: every finding, with source, confidence and the second check.
- `2026-12-29-harder-whole-plans.md`: twelve plans with several complications at once against Owl, the cause of every gap, and one new error.
- `2026-12-29-canada-benefits-check.md`: GIS, the Allowance and the federal and provincial benefits against the government's tables and pages.
- `2026-12-29-canada-pensions-check.md`: CPP and QPP start ages, the survivor's pension, RRIF and LIF withdrawals against official pages.
- `2026-12-29-canada-brute-force.md`: money conservation in random Canadian plans, and the planner's answers against trying every choice.
- `2026-12-29-canada-whole-plans.md`: twelve Canadian plans against Open Retire CA, the cause of every gap, and three rules corrected in V191.
- `2026-12-29-canada-official-pages.md`: the Canadian pages that had refused, read in the owner's browser: four rules to correct, ten settled.
- `2026-12-29-remaining-official-pages.md`: the last blocked pages, US and Canada: the US ones agree, four Canadian rules corrected in V194.
- `2026-12-29-rerun-2027.md`: every comparison again on the 2027 amounts, the older checks on V334, five findings, and what could not be opened.
- `2026-12-28-official-examples.md`: the official examples that match, the ones that do not, and why others could not be used.
- `outside-check/`: the scripts of the outside comparisons, kept runnable; its `README.md` says how.
- `evidence-2026-12-25/`: each auditor's coverage note (what was and was not checked), and `scripts-and-raw-results.tar.gz` with their scripts
  and raw results as they were, a record rather than a kit: paths in them point to a machine that no longer exists.
- `2026-12-20-cliff-plan-validation.md`: the cliff plan's own validation.
