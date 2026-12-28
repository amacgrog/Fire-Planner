# Official worked examples against the US planner (2026-12-28)

The examples printed in IRS publications and instructions and in federal regulations, read in the documents themselves on 2026-12-28, by an AI
session. The tests are `tests/unit/us/official-examples.test.js` (118 checks): every expected figure is the printed one, typed by hand.

**Result:** 54 examples can be put to the planner. 46 match at the document's own rounding. 8 do not:

- 2 are rules the planner simplifies: delayed credits for people born before 1943, and the withdrawal table for a much younger spouse;
- 3 are IRS examples that contradict the IRS's own rule or table;
- 3 come from a form that rounds a rate where the planner does not.

**What this shows and what it does not.** Each match is level A for that rule at the example's own amounts. An example tests one rule with one
or two sets of figures, not every branch, and most run the planner's rule by itself, not a whole plan. Most IRS documents are for 2025, and the
planner has only the amounts of 2026 and 2027, so an example is used only where its amounts can be handed to the rule, or where the year does not
matter. The planner's own amounts for a year are not tested here.

**Sources.** `https://www.irs.gov/pub/irs-pdf/<name>.pdf` and `https://www.law.cornell.edu/cfr/text/<title>/<section>`. ssa.gov refuses automated
visits and ecfr.gov is not reachable here, so Social Security's examples come from its regulations on Cornell's copy, not from its own pages.

## Examples that match (46)

| Document | Page or paragraph | Example | Printed | Does not cover |
|---|---|---|---|---|
| Publication 915 (2026) | 4 | single, 1,500 of benefits, 17,700 of income | none taxable | |
| | 8 | example 1, single | 2,990 | |
| | 9 | example 2, a couple | 0 | |
| | 10 | example 3, a couple | 6,275 | the cap at 85% (see Publication 590-A, pages 57-59) |
| | 12-15 | Terry Jackson, worksheets 1 and 4 | 3,000 and 2,500 | the election for back payments |
| 20 CFR 404.410 | (a) | Alex, own benefit at 62 | 751.70 a month | retiring later than full retirement age |
| | (b) | Ashley, spouse at 63 | 332.20 | a spouse with a benefit of their own; more than 36 months early |
| | (c) | Ms. Bogle, survivor at 64 | 729.70 | the limit when the deceased claimed early |
| Publication 590-A (2025) | 10 | Danny, pay of 3,500 | 3,500 | |
| | 16 | single, covered at work, 90,000 | no deduction | |
| | 17, 20 | example 2, both spouses | 0 and 5,250 | |
| | 57-59 | comprehensive example: benefits and an IRA together | 10,200 and 7,120 | the text prints 7,200 once, the worksheet 7,120 |
| | 44 | worksheet 2-2, Roth limit at 151,000 | 6,540 | page 40 prints 150,000 and 6,530 for the same person |
| 26 CFR 1.408A-3 | A-3, example 3 | pay of 900 | 900 | the 1998 limit |
| Publication 590-B (2025) | 8 | 100,000 at 75, spouse six years younger | 4,065 | |
| | 11 | beneficiary of 57 | 29.8 | |
| | 12 | heir of 55 in 2022, the year 2026 | 27.6 | what a plan draws: for deaths from 2020 it takes an even share of the ten years, more than this least amount |
| | 16-19 | Rose Green, conversion with money already taxed | 0.092 and 4,540 | a plan: it takes the already taxed share at the start of the year, not at the end, so it would show another share. Only the formula is tested |
| | 29 | Tom Jones, 3,000 at 35 | 300 | exceptions |
| | 36 | Amelia, Roth draw at 60 | nothing taxed | |
| 26 CFR 1.408-8 | (e)(4)(iii) | two IRAs, 150,000 at 75 | 6,097.56 | sharing it among heirs |
| 26 CFR 1.408A-6 | A-10, examples 1 to 7 | order of Roth IRA draws | seven sets | spreading 1998 income over four years |
| Form 5329 instructions (2026) | 4 | 33,000 at 53, conversions of 2022 and 2023 | 22,000 charged | |
| 26 CFR 1.402A-1 | A-7, A-8 | Roth 401(k), 12,000 of 23,000 | 11,400 and 600 | |
| Publication 575 (2025) | 28 | George, left at 49, draws at 55 | exception refused | |
| Form 8959 instructions (2026), most also in 26 CFR 1.1401-1 | 2-4 | Ann, Bob, Carl, Erin and Frank, Kathleen and Liam (5) | 0; 20,000; 75,000; 75,000; 180.00 | filing separately |
| 26 CFR 1.1411-2 | (b)(2) | A, two years | 0 and 760 | what counts as investment income |
| 26 CFR 1.199A-1 | (c)(3), examples 1 to 3; (d)(4), example 1 | the 20% deduction | 16,200; 13,400; 20,000; 0 | the range where it phases out; (d)(4) example 1 gives 0 for lack of wages and property, the planner gives 0 to every business above the range |
| Form 8962 instructions (2025) | 21 | Joe | 6,214 and 3,386 | sharing a policy; the table of 2021 to 2025 only |
| Publication 974 (2025) | 24 | Andrew, 85,800 at 275% | 4,290 and 358 | monthly changes |
| 26 CFR 1.36B-2 | (c)(2)(vi), example 5 | G, estimated at 140%, ends at 130% | the credit stays | no dollar figure; the premium is ours |
| Schedule 8812 instructions (2026) | 2 | example 1, 17 on December 30 | no child tax credit | the credit's amount; the 500 the planner gives instead |
| Publication 560 (2025) | 38, 40 | the rate table, 1% to 25%, with the 10% example | 25 rates | SEP and SIMPLE plans |

The figures for Joe and Andrew use the form's rounding (income as a whole percentage, the rate at four decimals), applied by the test.

## Examples that do not match (8)

| Example | Printed | Planner | Who it touches |
|---|---|---|---|
| **20 CFR 404.313(b)(2), Alan**: born 1933, claimed 12 months late | $825.60 a month | $845.20, $19.60 more | People born before 1943 who claimed after full retirement age **and** entered the amount at that age, and a survivor's benefit that rests on such an amount. The default input, the amount actually paid, is not affected. The planner gives everyone 2/3 of 1% a month; Alan's year gets 11/24. |
| **Publication 590-B, page 8**: the owner 75, the spouse 64 and sole beneficiary | $3,953 | $4,065, $112 more on $100,000 | Owners whose spouse is more than ten years younger and the sole beneficiary. The planner uses one table for everyone, a choice the help states. |
| Publication 590-A, page 19, example 1: joint, 126,500 | $6,825 | $6,830 | Nobody: line 4 of the same worksheet says to round up to the next $10, which gives 6,830. |
| Publication 590-B, page 12, Justin | $1,450 for 2025; $1,313 for 2026 | $1,449; $1,365 | Nobody: 38,400 / 26.5 is 1,449.06, and for 2026 the page uses the figure for 73 though Justin is 74 (25.5 in Table III). |
| Publication 590-B, pages 36-37, Ishmael | 10% on $10,000 | none | Nobody: the money was rolled over in 2016, and page 35 of the same document ends that tax after five years. (The planner does not know the first-home exception, which the example also uses.) |
| Publication 560, pages 40-41 | $14,540 | $14,603, $63 more | Self-employed people: the worksheet cuts the rate to 0.078, the planner uses 0.078341. The document asks for "at least 3 decimal places", so a finer rate is allowed. |
| Publication 974, page 45, Paulette and Quentin | $9,220 | $9,214 | Anyone with the premium credit: the form rounds the rate, the planner does not. The page also prints $9,604 once for the same line, a slip. |
| Publication 974, page 61, Carla Birch | $6,862 of credit | $6,856 | The same rounding. Her second figure ($1,794) and the deductible half of her self-employment tax ($2,119) match. |

Each is pinned in the tests with both figures, so a later change to either side shows. Nothing in `src/` was changed.

## Examples that could not be used

**Not in the planner:**

- Social Security: the earnings test and part-year benefits (20 CFR 404.435, .439, .441), the family maximum with children (.403), the disability offset (.408).
- Publication 915 (2026): example 4, page 11 (filing separately, living together); Ryan and Jordan (a benefit paid back); the back-payment election itself.
- Publication 590-A (2025): a spouse's IRA on the other's pay (page 10), excess contributions (pages 31, 35, 36), rollovers and repayments (pages 9, 27).
- Publication 590-B (2025): an annuity inside an IRA (page 8), gifts from an IRA to charity (page 14, Amy and Jim), Ms. Hibbard's heirs (page 37), disaster
  payments (pages 39-41). 26 CFR 1.408A-6, examples 8 and 9: undone conversions.
- Publications 575, 554, 721 and 939: pensions partly paid with taxed money (Simplified Method and General Rule), plan loans, 60-day rollovers,
  in-plan Roth rollovers, disaster payments.
- Publication 974 and Form 8962 instructions (2025): sharing a policy, the year of marriage, part-year cover, affordability of an employer's plan, the
  repayment limits, and Carla's looped deduction (the planner solves it another way). 26 CFR 1.36B-4: the same, on 2014 percentages.
- 26 CFR 1.199A-1(c)(3) example 4 and (d)(4) examples 2 to 12: real estate trusts, wages, property, losses, several businesses. Publication 560: SEP and SIMPLE plans.
- Form 6251, Publications 525 and 550, Schedule D instructions: stock options, bonds bought at a discount, basis of shares, wash sales, options,
  capital losses. The Schedule D tax worksheet has no filled example.
- Form 8960 instructions: trusts, foreign funds, loss carryovers. Publication 523: selling a home. Publication 527: rental depreciation. Publication 503: child care.
- Form 8959 instructions, examples 6 and 7: railroad pay. 26 CFR 1.1411-4: partnerships and losses. 1.121-2: selling a home. 1.199A-5: which
  businesses are services. 1.219-1: insurance contracts.
- Publications 501 and 17: who is a dependent. Publication 571: 403(b) life insurance. Schedule 8812, example 2: a child abroad.

**In the planner, but the example needs the amounts of a year it does not have:**

- Form 1040 instructions (2025), page 68: 25,300 of taxable income, tax 2,562. Publication 17 (2025): standard deductions (page 95), Owen and Sophia (page 44).
  Publication 554: Jean and Terry.
- Publication 560 (2025), pages 38-41: the self-employment tax part (13,596), on the 2025 ceiling.
- Publication 969 (2025), pages 6-7: health savings account limits, also with part-year months.
- 26 CFR 1.36B-3 and 1.36B-4: percentages of 2014.
- 26 CFR 1.408A-3, examples 1, 2 and 4: limits of 1998. 1.415(c)-1 and 1.414(v)-1: plan limits of 2006 to 2008. 1.1-1: tax tables of 1964 to 1971.
- 20 CFR 404.211: a benefit worked out from the earnings of 1951 to 1978.

**Nothing to use:** Schedule SE, Form 8995 and Form 8995-A instructions and 20 CFR 418 (Medicare surcharges) have no example with figures. Publication 505
(2026) is about withholding and estimated payments. Form 8606 instructions (2026, the web page):
contributions undone or returned, disaster, birth and adoption payments, and which form line a contribution goes on.

This list groups the documents' examples by subject where none can be used. It covers the documents named here, not everything the IRS prints, and in the long
publications on other subjects (501, 503, 523, 525, 527, 550, 571, 721, 939) the examples were skimmed, not worked through.

**Second look.** A separate AI session checked every typed figure against the documents on 2026-12-28. It found no wrong figure, two usable examples
that had been missed (added), and several places where this list said too much (corrected). No person has checked it.
