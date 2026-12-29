# How we know the numbers are right

The register of every check of the planners' results: what was checked, against what, the result, and what is still open. Update it in the
same commit as a new check, and mark a row stale when the code or the tax year behind it changes.

**In one line (2026-12-29, US V331):** ordinary US federal tax and the year-by-year arithmetic are well checked; eleven simple whole plans agree
with two planners written by other people, apart from named causes, and seven with fixed Roth conversions or real market years agree with one of
them, but for one with very large conversions (3.2%, explained); twelve harder plans that combine conversions, deaths, surcharges and state tax
end within 1.4% as they stand and within 0.2% once known differences of rules are lined up;
state tax is an estimate (71% of 960 households within $5 of one outside program, 83% within $100, every gap with a named cause); success rates rest on markets like those of the US record; Canadian taxes have not been checked with outside software.

## How strong is a check

| Level | Meaning |
|---|---|
| A | A person with the relevant training, or an official worked example or form |
| B | Independent software or data written by someone else (PolicyEngine, Tax-Calculator, Shiller's data) |
| C | A second calculation written for the check, from the law, by the same kind of AI that wrote the planner |
| D | The planner's own tests |

A level C check finds slips, not a misunderstanding both sides share. No area is level A as a whole; single rules that are stand in their own table below.

## What has been checked (US)

Version is the one the check ran on. V298 is `main` at 98129a5; V300 and V301 fix findings 1, 3 and 7 of the report, and only the rows those
fixes touch were run again. V327 and V331 rows were run on 2026-12-28 (V327 ones on V326, whose engine is the same), still on the 2026 amounts; every other row is older than
the engine changes since V301 and the 2027 amounts, and is due again (to-do 12). The date is 2026-12-25 unless a row says otherwise.
Rows marked "frozen" are also held by `tests/unit/us/outside-answers.test.js` on every change. Details, causes and what
each mismatch means: `2026-12-25-veracity-checks.md` ("the report" below).

| Area | Against | Level | Version | Result | Weak point |
|---|---|---|---|---|---|
| Federal income tax, 2026 | PolicyEngine 2.273.0 and Tax-Calculator 6.9.1, 1,224 households | B | V327, frozen | all within $1 | adults only, no itemizing |
| Federal tax, wider (children, self-employment, all filing setups, to $2M), minimum tax included | the same two, 3,480 households | B | V327, frozen | 3,466 within $1 of one of them; 2 of the rest are $1,686 to $2,380 too high | where the two disagree, one of them may be right by chance |
| Federal tax in later years | a calculator written from the statute, 20,712 cases | C | V298 | 20,711 match | the law as read by an AI, partly from memory |
| Medicare surcharges, contribution limits, IRA deduction, self-employment tax, required withdrawals, penalties | hand figures and formulas | C | V298 | 0 wrong | same |
| State income tax | PolicyEngine 2.273.0, 960 households in 39 states and DC, a couple's investments half each on both sides (Maryland, Indiana and the nine states without a tax on this income left out) | B | V331, frozen | 71% within $5, 83% within $100, 95% within $500 (68%, 80%, 93% while PolicyEngine had them all on one spouse); all 24 within $5 in AZ, CT, DE, GA, KY, LA, MI, NC, ND, NM, NY, OK, PA, within $100 in CA, IA, KS, MT, NE, UT; the other 21 have named causes, which close every gap to $5 in these 960 (`state-causes.mjs`) and 141 of 144 in new households; most too low: ME, RI, CO. Status per state: `2026-12-28-state-tax-by-state.md` | rests on one outside program; most of the laws behind the causes were compared with the states' own pages (`2026-12-28-state-tax-official-pages.md`), mostly for 2025; that found one more gap, Roth conversions in Maine (too low); high earners who itemize are off in more states (VA, OK, GA: they must itemize there too; MO: too high, they may choose) |
| Spouses taxed separately on one state return (AR, DC, DE, KY, MS, MO) | PolicyEngine, 72 couples, investments half each | B | V331, frozen | 41 of the 48 in KY, MS, DE and MO within $5 (all 12 in Delaware, 7 before V300), 18 of the 24 in DC and AR within $100 | the law was read in excerpts for five of the six; these couples are part of the row above |
| State tax in single years of whole plans | PolicyEngine, 294 household-years in CA, GA, IL, MN, NC, NY, PA | B | V298 | 267 within $5, worst $264 (California's 2025 amounts); federal 294 of 294 | seven states |
| Health insurance credit | PolicyEngine, 1,632 households | B | V327, frozen | 1,533 within $25; the rest: 52 with Medicaid in the household, 25 Basic Health Program, 18 Alaska and Hawaii, 4 rounding | one outside program. The 1,460 published before counted 84 households whose children alone are on Medicaid as paying nothing; that was the comparison's error |
| Money conservation | 8,100 random households, about 348,000 years, and 95,474 years of past markets | C | V301 | no leak, and no "not a number" (one household before V301) | an error that keeps the total does not show |
| Housing, loans, pay, Social Security, withdrawals, inherited accounts | formulas written for the check | C | V298 | match | see `evidence-2026-12-25/projection-coverage.md` |
| The fixes of V275 to V298 | hand figures, 22 checks, and the rows above | C | V298 | no fix found wrong | Nebraska's cap and separate filing rest on the audit's reading of the law |
| Pay, rent and housing costs on a path's inflation | the same plan typed in at that inflation | C | V298 | equal in every year | two households |
| Balances in today's dollars | 1,668 figures read in the page (tiles, table, export, report) | C | V298 | none wrong | chart, tooltips and comparison by reading the code |
| **Whole plans** | Owl 2026.11.19 and RetireGolden 0.6.0, eleven households, year by year, Texas | B | V327 against Owl, frozen (ten end balances); V301 against RetireGolden | Owl: ten within 0.5% at the end, one running out at the same age; RetireGolden: eight within 2.2%, two apart by its own rules (10% to 19%), one the same; causes named | money leaving on 1 January, not our default; no conversions, no bonds, steady returns |
| Whole plans with Roth conversions | Owl, three plans with the same conversion fixed in both every year, Texas, steady returns; one of them early retired with the insurance credit | B | V327, frozen | ends 0.3% ($25,000 a year), 0.7% ($60,000) and 3.2% ($150,000) below Owl | Owl converts on 1 January and we in December, which explains part. The 3.2% comes from ages 69 and 70: Owl's January conversion empties the traditional account, so living costs come untaxed from the Roth; ours come from the traditional account first ($19,988 and $2,518 more tax, then 25 years of growth). How much to convert is not compared |
| Whole plans in real market years | Owl, a single person from 1929, 1966 and 1982, and one plan with conversions from 1966, Texas | B | V327, frozen | within 0.3%; with conversions 0.8% below | all stocks: no bonds, so the bond reserve is not tested; three start years; money leaving on 1 January |
| Whole plans with state tax | Owl, the eleven households in New York and in California | B | V327 | nineteen of the twenty plans that last within 0.7%; the large brokerage plan in New York ends 1.2% lower than Owl's, explained on 2026-12-29: 0.7 points are New York's take-back of its lower brackets, which Owl leaves out, the rest is how dividends of the year of a withdrawal are counted | two states |
| Harder whole plans | Owl, twelve plans that combine conversions, a death, Medicare surcharges, the insurance credit, a pension, past markets and the tax of NY, PA, NC, AZ or TX (2026-12-29) | B | V331, frozen | as they stand eleven end within 1.4% of Owl, seven of them within 0.4%, and one runs out at the same age; with known differences of rules lined up all eleven within 0.2%. Found an error: the cost basis falls with the market. `2026-12-29-harder-whole-plans.md` | money leaving on 1 January; bonds only as a fixed mix at a steady return, not our reserve; some causes are read off the figures, not tested; the plan that runs out misses its last year by $451 |
| Whole projection | a separate model, 3 retired Texas households | C | V298 | two within 0.2%; the third runs short at the same age | very few households |
| Market history | Shiller's data, 66 start years, six spending levels | B | V298 | 0 to 2 start years differ at each level | stocks only; the planner's named source not read |
| The market history itself | the copy of the same table inside Owl, and Shiller's price index | B | V327 | 98 years: bonds equal, stocks within 0.01 but 2025 (17.78 here, 17.72 there), inflation within 0.06; inflation within 0.03 of Shiller in every year | Owl's copy has the same source, so an error of the source would not show |
| Success rates under other assumptions | the planner's own engine, two households, 1,500 paths (`mc-sensitivity.mjs`) | D | V327 | stocks 1, 2 and 3 points a year below the record: Monte Carlo 93%, 88%, 81%, 74% and 92%, 86%, 79%, 70%; blocks of 1 to 20 years instead of 5: 90% to 98% and 89% to 95% | not a check of correctness: it shows how much rests on the record repeating. Both with the default bond reserve. The entered return is not used in these rates, but any changed input draws new random paths, which can move Monte Carlo by a point or two. Since US V330 / Canada V183 both views show the rate for the plan on screen at 1, 2 and 3 points lower |
| Bucket strategy and Monte Carlo | a separate copy of the method; 20,000 separate paths | C | V298 | start years that last: 0 to 2 apart; Monte Carlo within 2.2 points | balances with bonds differ, the copy does not trim the reserve as the planner does |
| Spending room | brute force on the same engine, 44 households | C | V301 | match | an engine error would not show |
| Retirement age, optimizer, claiming age | brute force on the same engine | C | V298 | match | an engine error would not show |
| Main page flows | real clicks and typing, computer and phone width | C | V298 | no page error, nothing hangs | no real phone, Safari, Firefox or screen reader |
| Wording, example values, saved plans, files, accessibility | the first-user audit | C | V274; main fixes again on V296 | findings listed | stale: read again after the next change of texts |
| Every audit finding | three reviewers trying to disprove it | C | V274 | 98 of 183 confirmed, 27 on behavior only, 9 deliberate, 6 overstated, 8 unsure, 35 not reached | |
| Cliff plan | see `2026-12-20-cliff-plan-validation.md` | C | that file | that file | |

## Read on the official page

| Rule | Page | Level | Result |
|---|---|---|---|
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
| 1 | Decide on the report's open findings: 2 (California, waits for 2027), 4, 5, 6 and 8 | all small or rare; 1, 3 and 7 are fixed | the owner, then a session |
| 2 | Open the official state pages listed in `2026-12-25-audit-fixes.md`, except Delaware's exclusion from 60, read on 2026-12-25 | those rules rest on excerpts or secondary sources | a person with a browser |
| 3 | Enter the eleven households of `2026-12-25-household-sheet.md` in one or two paid planners | the outside planners so far are free ones, whose own checking we do not know | a person |
| 4 | A tax professional reads five to ten sample years | the only way past "AI checked AI" | a person |
| 5 | Whole plans with the bond reserve and at the default withdrawal timing against another planner; combinations of the rest are compared since 2026-12-29 | no free program tried holds either; a paid planner (3) may | a person |
| 6 | Official examples, what is left: decide on late credits for people born before 1943; the examples on ssa.gov itself; read again when the IRS prints its documents for 2026 | 46 of 54 are matched since 2026-12-28; ssa.gov is closed to a session, and most IRS documents were still for 2025, whose amounts the planner does not have | the owner, then a session |
| 7 | Areas no one checked: self-employed contributions in whole plans, bond building, survivors in the retirement answers, state tax in later years beyond seven states, conversion sizing | gaps named by the auditors | a session |
| 8 | The stock and bond returns against their named source itself (NYU Stern), 2025 above all | Owl's copy of it agrees but for 2025; the site is blocked here | a person, or allow the host |
| 9 | Add the 2027 amounts to the frozen outside answers (2026's are in the automatic tests since 2026-12-28) | so a later change cannot silently break a published claim | a session, once the outside programs have them |
| 10 | Five first-time users on their own phones | tests whether the answer is understood, not only right | people |
| 11 | Bring the page's "How this was checked" text up to date from this register, with its limits | it still describes the older, narrower checks | a session |
| 12 | Rerun every row not marked V327 or V331, and the level B rows on 2027 amounts | the engine has changed since V301; every row above is for 2026 | a session |
| 13 | Canada: tax, benefits, credits | not audited | later, by the owner's choice |
| 14 | Decide which state rules to add or correct, in the order of `2026-12-28-state-tax-official-pages.md`: Maine, New Jersey, Vermont and Virginia first | Maine's tax is up to $4,941 a year too low above an ordinary income, and up to about $4,400 a person too low in a year with a Roth conversion (a couple can pass $8,000); New Jersey's is too high for retirees living on a brokerage account | the owner, then a session, after a person has opened the Maine, New Jersey and Vermont pages (an AI session read them on 2026-12-28) |
| 15 | Decide on two findings of `2026-12-29-harder-whole-plans.md`: the cost basis that falls with the market (both planners), and North Carolina's cuts from 2030 | the first taxes a recovery as a gain: nothing in most start years, up to $78,822 of tax over a plan with a large new brokerage account; with marketplace insurance it can make a plan look better, by up to $2.6 million at the end in the worst start year; the second is up to about $1,200 a year too high | the owner, then a session; a person opens North Carolina's law first |

## Rules for a new check

1. Write down the version, date, what it was compared with, how many cases, the result and what it did not cover.
2. Save the script here, or in the evidence folder, so that someone else can rerun it.
3. Say how the source was seen: read, a search excerpt, another program's code, or memory.
4. Record findings that turned out wrong as well.
5. A claim shown to users must name a row above. When the row goes stale, the claim comes down.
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
- `2026-12-28-official-examples.md`: the official examples that match, the ones that do not, and why others could not be used.
- `outside-check/`: the scripts of the outside comparisons, kept runnable; its `README.md` says how.
- `evidence-2026-12-25/`: each auditor's coverage note (what was and was not checked), and `scripts-and-raw-results.tar.gz` with their scripts
  and raw results as they were, a record rather than a kit: paths in them point to a machine that no longer exists.
- `2026-12-20-cliff-plan-validation.md`: the cliff plan's own validation.
