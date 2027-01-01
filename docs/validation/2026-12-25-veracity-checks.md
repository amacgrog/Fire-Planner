# Veracity checks on US V298 (2026-12-25)

**Since then:** findings 1, 3 and 7 are fixed (US V300 and V301); see "Fixed since". The tables below are V298 unless they say otherwise.

Tested: `main` at 98129a5 (US V298), the version after the first-user audit's fixes. "Before" is V274 (163f4c4). Canada was not tested.
An AI session did this work. It is not an independent audit, and no person with tax training has read it.

## In short

- **Holds up.** Two retirement planners written by other people give nearly the same whole plans. Without state tax, ten of the eleven
  households end within 0.7% of Owl; the gaps have named causes, mostly the date on which money is assumed to move.
- **The audit's fixes hold up.** No fix was found to be wrong, and nothing needs a quick correction after the merge.
- **One gap was large enough to consider fixing, and is fixed in V300:** Delaware couples of 65 and over with investment income paid $611 to $1,255 a year too much in the planner.
- **Still unproven:** see the end of this file. The main ones: the default timing of withdrawals, conversions and bonds against another
  planner, state tax beyond one outside program, and any reading by a tax professional.
- **One new small error on the hopeful side** (finding 3), found only because two other planners were set beside ours year by year.

## Findings, by effect on a user

| # | Finding | Who | Size | Kind |
|---|---|---|---|---|
| 1 (fixed in V300) | Delaware's $12,500 exclusion at 60 and over leaves out interest, dividends and gains | couples 65+ in Delaware with investments | $611 to $1,255 a year too much tax in the cases run | known simplification (states1-de-inv), above the owner's $500 line; the statute's text was not readable here |
| 2 (fixed with the 2027 refresh) | California starts from 2025 amounts, as its note says | California | $13 to $264 a year too much | waits for the 2027 tax-year refresh |
| 3 (fixed in V301) | In the year an account is emptied, the growth lost by taking that money out before the year's end is not charged. Known in the code ("floored at 0"), its size not | anyone whose brokerage, traditional or Roth account runs out, at the default setting too | flatters the plan: sustainable spending $36 to $71 a year too high in five plans, end balance 0.1% to 2% too high (more when almost nothing is left), 1 of 65 past start years in one plan | small error |
| 4 | The taxable share of a brokerage sale is measured after the year's growth, though the money leaves earlier | large brokerage accounts | $230 to $630 a year too much for $3.5 million with money leaving on 1 January; about half that growth at the default setting | small simplification, on the careful side |
| 5 | With minimum tax and a mortgage, the planner takes the standard deduction where itemizing would lower the total | gains above $1.2 million in one year | $1,686 to $2,380 too much, 2 of 3,480 households | rare error |
| 6 | Interaction of the lowest gains rate with the worksheet's floor | 8 of 3,480 households | $5 to $45 too much | rare error |
| 7 (fixed in V301) | One odd random household gives "not a number" from age 92, after its money has run out | 1 of 8,100 random households | the late years of that plan are unusable | old error (also in V274): a balance of −0.0000000000055 is not treated as zero |
| 8 | Tax credit for three or more children, unusual incomes | 4 of 3,480 households | −$344 to +$172 | the two outside programs disagree with each other too |

## Fixed since: finding 1, Delaware (US V300)

- **The rule.** From 60, each person excludes up to $12,500 of pensions and "eligible retirement income": withdrawals from IRAs and 401(k)s,
  interest, dividends, gains after losses, and net rental income. Under 60 it is $2,000, of pensions only. Spouses each have their own limit and
  one cannot use the other's; income held jointly counts half to each.
- **How it was seen.** Search excerpts of the state's own pages (the 2025 PIT-RES instructions for this line, the Division of Revenue's questions
  and answers, and section 1106(b)(3) itself), and PolicyEngine's code, which has the same rule. All of them agree. The owner then opened page 6 of the
  [2025 instructions](https://revenuefiles.delaware.gov/2025/PITForms_Instructions/Instructions/PIT-RES_Instructions_2025-01.pdf) on
  2026-12-25 (the state's sites are blocked for a session): it confirms the rule, and its worked example is one of the tests.
- **Result.** All 12 couples match PolicyEngine to the dollar (7 before; the other five paid $611 to $1,255 too much). In the 960-household run only five
  Delaware couples moved. That run gives the outside program all investments on one spouse, so a gap stays there that is not an error of the planner. (Split since 2026-12-28: all 24 Delaware households match.)
- **Left out:** rental income inside the limit (the planner has no such input), the larger limits for military pensions, and a new test of years
  lived in Delaware (three; five for people who move there from 2027), which the planner assumes is met.

## Fixed since: findings 3 and 7 (US V301)

**Finding 3, the emptied account.**

- **Why it was dropped.** Each balance was held at zero after the timing step only so that it could not go negative. The rest of the loss vanished with it.
- **Now** it is charged to the accounts that paid that year, then to the others, in the order of the withdrawals (bonds and cash included), then to
  inherited accounts and home equity. What nothing can pay was never there to spend and shows as a shortfall. Projection, historical and
  Monte Carlo runs use the same code. With money leaving at the end of the year nothing changes: all 587 US snapshot scenarios are identical.
- **Canada does not have this error.** Its planner has no withdrawal timing: all money leaves on 31 December, after a full year of growth.

| `emptied-account.mjs`, default setting | Before | V301 |
|---|---|---|
| The example plan, balance at the end | $10,694,646 | $10,666,560 |
| Single 62, $1M, spending $50,000 | $1,799,688 | $1,793,922 |
| The same, spending $55,000 | $940,034 | $922,638 |
| ... past start years that last | 50 of 65 | 49 of 65 |
| Most yearly spending that lasts, example plan | $71,704 | $71,619 |
| The same, single 62 | $60,116 | $60,050 |

The table above says $36 to $71 a year for the spending; that came from a search in steps of about $35. To the dollar it is $66 and $85.
Among the 44 households of the spending-room check the room falls by $400 a year or less in 42; in two the automatic plan also picks other
conversions, and it falls by $800 and $1,400. The $800 turns a plan with $100 to spare from "Tight" to "Short".

**The eleven whole plans.** Six had no such year and did not move, and the plan that runs out still does so at 79. The other four, Texas, end balance:

| Household | Owl before | Owl V301 | RetireGolden before | RetireGolden V301 |
|---|---|---|---|---|
| Traditional 62 | +0.18% | −0.30% | +0.44% | −0.05% |
| Roth 63 | +0.22% | −0.01% | −0.20% | −0.43% |
| Two retirement dates | +0.63% | +0.35% | −0.05% | −0.33% |
| Mortgage | +0.18% | −0.03% | −0.35% | −0.56% |

Not every gap got smaller, because this error had been hiding part of others that go the other way: an unspent required withdrawal is reinvested in
December here and in January there, and RetireGolden pays dividends on money already withdrawn. The test of that: with the December rule lined up
too, the V301 engine gives the same balance to the cent as the lined-up copy of V298 did, so the "lined up" columns of check 3 stand as they are
(0.00% for the traditional plan against RetireGolden).

**Finding 7, "not a number".** The total of the inherited accounts was kept by subtracting each withdrawal and ended a hair below zero. The bond limit, a
percent of the portfolio, then went below zero, and trimming the empty bond reserve divided zero by zero. The total is now added up from the
accounts after each withdrawal, and an empty reserve is not trimmed. A search through 8,100 households found no other account balance below zero.
What was paid for the brokerage stocks can end a hair below zero, but every place that reads it already treats that as zero.

**Run again on V301:** money conservation, 8,100 households and 2,434 runs through past markets (95,474 years): no leak, largest difference $0.11, no
"not a number". Spending room, 44 households: brute force agrees. Owl with state tax, all eleven households: see check 3.

## Check 1: review of the fixes

`outside-check/fix-review.mjs`, 22 checks against hand figures, all as expected, plus the reruns below.

| Fix | Result |
|---|---|
| Minimum tax | 48 households owe it; 46 within $1 of an outside program, 2 are finding 5 |
| Itemized-deduction limit | matches a calculator written from the statute in 20,711 of 20,712 cases |
| Medicare surcharge lines, poverty line | indexed once, not twice; the top line is held through 2027, then indexed |
| Spousal Social Security | 7,098 couples after full retirement age, 0 wrong (1,366 were wrong before) |
| IRA limits and deductions beside deferrals | 8,060 cases, 0 wrong |
| Pennsylvania, New Jersey, Massachusetts contributions | taxed once: no deduction going in, and the contributed part free coming out, to $0.00 in every year. New Jersey returns contributions first where its worksheet spreads them (from memory and another program's code): only the timing differs |
| Nebraska's cap | the state tax equals the federal tax at two low incomes and is below it at a higher one |
| Pay, rent, property tax and insurance on a path's inflation | every year equal to a plan typed in at that inflation; a control with other inflation differs |
| End-of-year prices | 1,668 figures read in the page at 10% inflation (tiles, table, export, report): none wrong. The chart, its tooltips and the comparison were checked by reading the code only |

Couples who file separately on one state return (72 couples, PolicyEngine with the investments split half each):

| State | Close | What is left |
|---|---|---|
| Kentucky | 12 of 12 within $5 | |
| Mississippi | 9 of 12 within $5 | $720 to $5,120 on withdrawals before 59½; the audit's reading of the law backs the planner |
| Missouri | 8 of 12 within $5 | $136 to $334, a health premium subtraction (the audit's reading, not rechecked) |
| Delaware | 7 of 12 within $5; all 12 since V300 | finding 1, fixed |
| DC | 10 of 12 within $100 | $55: the 2026 deduction is not published; two others where PolicyEngine leaves out the deduction for older people |
| Arkansas | 8 of 12 within $100 | about $100, not explained |

The rules themselves still rest on search excerpts for five of the six states. Only another program's agreement was added here.

## Check 2: every US row again

| Area | V274 | V298 |
|---|---|---|
| Federal tax, 1,224 households | all within $1 | the same |
| Federal tax, wider, 3,480, minimum tax included | 3,411 within $1 of one program | 3,466; the other 14 are findings 5, 6 and 8 |
| Later years, 20,712 | 20,711 | 20,711 |
| Health insurance credit, 1,632 | 1,438 within $25 | 1,460 (corrected 2026-12-28: 1,533; the comparison had taken 84 households whose children alone are on Medicaid as paying nothing); the rest as counted then: 120 Medicaid, 25 Basic Health Program, 23 Alaska and Hawaii, 4 rounding |
| State tax, 960 | 53% / 69% / 89% within $5 / $100 / $500 | 61% / 77% / 92% |
| Money conservation, standard years | leaks in 20 of the first 1,500 households | 8,100 households, about 348,000 years: no leak; finding 7 |
| Money conservation, historical years | not run | 2,382 runs, 93,489 years: no leak |
| Required withdrawals, spousal benefits, down-year conversions | wrong in the audit's cases | all match |
| Three whole projections | 0.01% to 0.2%, third short at 94 | within 0.2%, third short at 94 |
| Market history against Shiller's data, 66 start years, six spending levels | 0 to 2 years differ | 0 to 2 years differ |
| Bucket strategy, 48 set-ups, 69 start years | counts equal or 1 to 2 apart | identical to V274. Balances with bonds differ, because the comparison does not trim the reserve the way the planner does |
| Monte Carlo against 20,000 separate paths | about the same | within 2.2 points, which is the spread between seeds at 2,000 paths |
| Spending room (44), retirement age (12), claiming age (8) | brute force agrees | the same |
| Optimizer, 14 households | never worse than off | never worse; the promised gain equals the gain on rerun |
| Main page flows, computer and phone width | findings listed | no page error, nothing hangs, no sideways scrolling |

## Check 3: whole plans against planners written by other people

Eleven households (`outside-check/whole-plans/households.json`), 30 to 43 years each: single and couple retirees, an early retirement on marketplace
insurance, nearly all traditional, nearly all Roth, a large brokerage account, a pension, two people stopping work in different years, a
mortgage, a death, and a plan that runs out. All start on 1 January with the same withdrawal order. No conversions, no bonds, steady returns.

Compared with Owl 2026.11.19 and RetireGolden 0.6.0, both run here as published. Neither publishes an audit that we know of, so agreement makes a shared slip
unlikely but does not prove the law. Texas, end balance, ours against theirs:

| Household | Owl | RetireGolden | Owl, two rules lined up* | RetireGolden, the same* |
|---|---|---|---|---|
| Single 65 | −0.08% | −0.74% | 0.00% | 0.00%, every figure of every year |
| Couple 66/64 | −0.04% | −1.15% | +0.01% | +0.01% |
| Early 52/50 | −0.23% | +15% | −0.09% | +19% |
| Traditional 62 | +0.18% | +0.44% | −0.11% | 0.00% |
| Roth 63 | +0.22% | −0.20% | −0.01% | +0.02% |
| Brokerage 60 | −0.45% | −2.15% | −0.06% | −0.03% |
| Pension 65/63 | −0.17% | −0.23% | −0.01% | +0.03% |
| Two retirement dates | +0.63% | −0.05% | +0.41% | −0.18% |
| Mortgage | +0.18% | −0.35% | +0.08% | +0.54% |
| A death at 80 | −0.15% | −11% | −0.01% | −10% |
| Runs out | lasts through 78; ours runs out during 79 | both run out at 79 | the same | the same |

\* No dividends, and a temporary copy of our engine with two of our timing rules changed to theirs: an unspent required withdrawal
leaves in January instead of December, and finding 3 is charged. This shows what the gaps are made of; it is not how the planner runs.

Causes found:

- **RetireGolden pays a year of dividends on money already withdrawn** (1.5% of $54,435 is $817, exact). It explains most of its gaps with dividends.
- **An unspent required withdrawal** is reinvested in December here, in January there.
- **Finding 3**, the emptied account. With it lined up too, the traditional plan equals RetireGolden to the dollar at the end.
- **Finding 4**, the taxable share of a sale.
- **The year of a death:** we file jointly for that year, which the law allows; both others file single from the next year they model.
- **RetireGolden stops the dead partner's required withdrawals.** Owl continues them, as we do. This drives the 10% gap.
- **RetireGolden drops the insurance credit from the third year** in the early plan, saying facts are missing. This drives the 15% to 19% gap.
- **Owl** pays 11 checks in the first Social Security year and gives a year's contributions half a year of growth.
- **RetireGolden pays $6,557 in a 16th year of a 15-year mortgage.** This is nearly all of the mortgage plan's gap.
- **Which partner's IRA is drawn first** differs, so later required withdrawals differ (couples, from 75). Seen in the yearly figures, not
  split further; it is at most 0.2%.

With state tax (V301, all eleven households; V298 had six): against Owl, the plans that last are within 0.6% in New York and 0.7% in California, but for
the large brokerage plan in New York, which ends 1.2% lower than Owl's. That gap was the same in V298 and is not explained. RetireGolden's state tax is further away, and it
appears not to index some brackets (inferred, not proven). So single years of the same plans were given to PolicyEngine:

| State | Years | Within $5 | Worst |
|---|---|---|---|
| Pennsylvania, Illinois, North Carolina, Georgia | 168 | 168 | |
| Minnesota | 42 | 41 | $123 |
| New York | 42 | 39 | $75 |
| California | 42 | 19 | $264 (finding 2) |

Federal tax was within $5 in all 294 years.

Could not be matched: Owl has the standard deduction only and no minimum tax, and it is an optimizer held to our order. RetireGolden has no payroll tax (added by hand)
and needs yearly insurance contracts. A third planner, Ignidash, could not be fetched here. For paid and web-only planners a
person can use `2026-12-25-household-sheet.md`.

## Looked like findings, turned out wrong

- Massachusetts taxing contributions twice: the first test forgot brokerage gains and the senior deduction's end after 2028.
- Pennsylvania taxing draws after 60: the test forgot that state's tax forgiveness for low incomes.
- Georgia $837 to $3,036 off: the outside run had put all gains on one partner. Split evenly, all 42 years match.
- California leaving out the senior credit: it does not; the gap is the 2025 amounts.
- Report columns priced a year off: the test had read yearly amounts as balances.
- The early plan 15% too high: the other planner's missing credit, see above.

## How sources were seen

Outside programs: run here. Shiller's data: a public copy, downloaded. Federal law in the later-years calculator: from the audit's reading and
memory. State law: not read here; Delaware's code site refused access. New Jersey's worksheet: memory and another program's code.

## Not proven

1. The default setting, money leaving through the year, against another planner: both others use 1 January.
2. Roth conversions, the cliff plan, bonds and changing markets against another planner. They were checked on our own engine or on replicas.
3. State tax beyond PolicyEngine, and yearly state tax outside the seven states above.
4. Everything only a person can do: a tax professional reading sample years; the blocked state
   sites; NYU Stern's returns; the household sheet in paid planners; first-time users on their own phones.
