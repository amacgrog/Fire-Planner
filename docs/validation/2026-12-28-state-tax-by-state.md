# State income tax, state by state (2026-12-28, US V331)

The state tax of 960 made-up households (24 in each of 39 states and DC) against PolicyEngine US 2.273.0, tax year 2026, with a status for
each state. An AI session did this work; no person with tax training has read it. Nothing in the planner was changed: the fixes are the owner's choice.

**Later the same day the causes were compared with the states' own pages**: `2026-12-28-state-tax-official-pages.md` has the text, the tax year and the link for each. Corrections from it are marked “official page” below.


**Later on 2026-12-28, V333:** Maine was corrected (the shrinking deductions, and Roth conversions). All 24 Maine households are now within $7.16
(5 were within $5 and 15 within $500 before), and the totals are 692 / 812 / 922 of 960. The tables below are the state before that.

**On 2026-12-29, V336:** New Jersey, Vermont, Virginia and Louisiana's 2026 deduction were corrected. Vermont and Virginia: all 24 within $2; New Jersey: 16 within $5 and all within $204, the rest
being Medicare premiums (all 24 within $5 with them). Totals 733 / 849 / 932 of 960. Those causes are out of `state-causes.mjs`.

**On 2026-12-31, V346:** Rhode Island and Colorado were corrected: all 24 of each within $1. Totals 742 / 858 / 941 of 960. Their causes are out of `state-causes.mjs`. Another 128 households
of the two states, with incomes on both sides of each step from $200,000 to $1.1 million, agree within $1 on the amounts of 2026 (PolicyEngine 2.276.19; made for this check, not kept).
On those of 2027 Rhode Island is within $14, but for a few households that PolicyEngine's forecast of the range puts a step away (about $210 single, $415 joint); Colorado is $79 to $274 off at every
income, by the sales tax refund PolicyEngine forecasts.

## In short

- **The match, before and after.** Earlier runs gave PolicyEngine all of a couple's investments on one spouse. The planner has half each. With half
  each on both sides:

  | | within $5 | within $100 | within $500 |
  |---|---|---|---|
  | before | 654 (68%) | 767 (80%) | 893 (93%) |
  | after | 683 (71%) | 801 (83%) | 913 (95%) |

- **The split explains Delaware, Georgia and Kentucky completely**, and parts of Arkansas, DC, Mississippi, Missouri and West Virginia.
  In Virginia it uncovered a gap it had hidden. All other states are unchanged.
- **Every gap in these 960 has a named cause.** With the causes below added to the planner's own rules, all 960 households come within $5
  (`outside-check/state-causes.mjs`). That shows where a gap comes from, not who is right, and some corrections use PolicyEngine's own amounts.
  An independent review tried them on 144 new households in the states with gaps: 70 were within $5 before, 141 after. Two of the other three are high earners
  who itemize on the federal return (below); an Alabama one is $43 off, not explained.
- **13 states match and 6 are close.** In Mississippi and Oregon the planner is not at fault. In the other 19 (18 states and DC) at least part of the gap is the planner's.
- **Mostly the planner is too high, but its own largest errors are too low.** Of the 159 gaps over $100, 115 are too high and 44 too low. Too low, in dollars: Maine to
  $4,941, Rhode Island to $1,971, Colorado to $1,474, DC once $1,388.

## Status of each state

Counts are households of 24 within $5 / $100 / $500. The gap is the planner minus PolicyEngine: + means that the planner's tax is higher.
"Matches": all 24 within $5. "Close": all 24 within $100. "Off": at least one further away. No state is "off, not explained".

| State | Status | Before the split | After | Largest gap after |
|---|---|---|---|---|
| Alabama | off, known reason | 10 / 14 / 21 | 10 / 14 / 21 | +$835 |
| Arizona | matches | 24 / 24 / 24 | 24 / 24 / 24 | 0 |
| Arkansas | off, known reason | 7 / 14 / 23 | 7 / 19 / 24 | +$295 |
| California | close, known reason | 23 / 24 / 24 | 23 / 24 / 24 | −$48 |
| Colorado | off, known reason | 21 / 21 / 21 | 21 / 21 / 21 | −$1,474 |
| Connecticut | matches | 24 / 24 / 24 | 24 / 24 / 24 | 0 |
| Delaware | matches | 14 / 15 / 16 | 24 / 24 / 24 | 0 |
| Georgia | matches | 19 / 19 / 19 | 24 / 24 / 24 | 0 |
| Hawaii | off, known reason | 2 / 7 / 18 | 2 / 7 / 18 | +$889 |
| Idaho | off, known reason | 13 / 13 / 22 | 13 / 13 / 22 | +$518 |
| Illinois | off, known reason | 21 / 21 / 24 | 21 / 21 / 24 | −$194 |
| Iowa | close, known reason | 23 / 24 / 24 | 23 / 24 / 24 | +$36 |
| Kansas | close, known reason | 12 / 24 / 24 | 12 / 24 / 24 | +$78 |
| Kentucky | matches | 15 / 15 / 24 | 24 / 24 / 24 | 0 |
| Louisiana | matches | 24 / 24 / 24 | 24 / 24 / 24 | −$2 |
| Maine | off, known reason | 5 / 13 / 15 | 5 / 13 / 15 | −$4,941 |
| Massachusetts | off, known reason | 12 / 21 / 24 | 12 / 21 / 24 | +$200 |
| Michigan | matches | 24 / 24 / 24 | 24 / 24 / 24 | 0 |
| Minnesota | off, known reason | 18 / 19 / 24 | 18 / 19 / 24 | −$405 |
| Mississippi | planner right, PolicyEngine off | 13 / 13 / 20 | 18 / 18 / 19 | +$5,880 |
| Missouri | off, known reason | 12 / 16 / 24 | 15 / 17 / 24 | +$334 |
| Montana | close, known reason | 14 / 24 / 24 | 14 / 24 / 24 | +$17 |
| Nebraska | close, known reason | 18 / 24 / 24 | 18 / 24 / 24 | +$16 |
| New Jersey | off, known reason | 15 / 17 / 19 | 15 / 17 / 19 | +$1,513 |
| New Mexico | matches | 24 / 24 / 24 | 24 / 24 / 24 | 0 |
| New York | matches | 24 / 24 / 24 | 24 / 24 / 24 | +$1 |
| North Carolina | matches | 24 / 24 / 24 | 24 / 24 / 24 | 0 |
| North Dakota | matches | 24 / 24 / 24 | 24 / 24 / 24 | 0 |
| Ohio | off, known reason | 2 / 14 / 24 | 2 / 14 / 24 | −$389 |
| Oklahoma | matches | 24 / 24 / 24 | 24 / 24 / 24 | 0 |
| Oregon | planner right for what it models; difference of input | 23 / 23 / 24 | 23 / 23 / 24 | −$250 |
| Pennsylvania | matches | 24 / 24 / 24 | 24 / 24 / 24 | 0 |
| Rhode Island | off, known reason | 18 / 18 / 18 | 18 / 18 / 18 | −$1,971 |
| South Carolina | off, known reason | 21 / 21 / 24 | 21 / 21 / 24 | +$350 |
| Utah | close, known reason | 17 / 24 / 24 | 17 / 24 / 24 | −$35 |
| Vermont | off, known reason | 0 / 0 / 19 | 0 / 0 / 19 | +$619 |
| Virginia | off, known reason | 12 / 21 / 24 | 8 / 13 / 24 | +$350 |
| Washington DC | off, known reason | 0 / 14 / 15 | 0 / 21 / 22 | −$1,388 |
| West Virginia | off, known reason | 22 / 22 / 24 | 23 / 23 / 24 | −$115 |
| Wisconsin | off, known reason | 12 / 12 / 23 | 12 / 12 / 23 | +$516 |

**Not compared (11).** Maryland and Indiana: the planner adds county tax and PolicyEngine's figure does not. No tax on this income: Alaska, Florida,
Nevada, New Hampshire, South Dakota, Tennessee, Texas, Washington and Wyoming. (Washington taxes large long-term gains; not compared either.)

## Causes, and who is right

"Left out" means that the planner does not have the rule. "In the notes" means that the state's help page already says so.
"Read" is the official text itself; "excerpt" is a search result's quotation of it. Most state sites refuse this kind of session, so many rules
were seen only as excerpts or in PolicyEngine's code, which is the program being compared and so no independent proof. The last column is how this comparison saw them;
most of them were opened later on the official pages and hold, with the corrections marked below.

| State | Cause | Whose | How the law was seen |
|---|---|---|---|
| Alabama | Too high for people with a job. Alabama lets you itemize the Social Security and Medicare tax taken from your pay; the planner always takes the standard deduction. The 3.8% federal investment tax, also deductible, adds up to $82 | left out (the second is in the notes, the first is not) | Schedule A line 6 (excerpt) |
| Arkansas | A $60 credit for each person with taxable income of at most $27,600, the full $60 to $26,500 (2025, official page), and a second $29 credit at 65 without retirement income: $60 to $90 too high for many couples. The rest, and the one gap of $295, is PolicyEngine raising the amounts of 2026 for inflation a second time | small credits left out, not in the notes; the $295 is PolicyEngine’s | credit worksheet (excerpt: income limit only); amounts: the state’s 2026 withholding formula, read earlier |
| California | One person: the exemption credits shrink with the federal income, and the planner uses the state’s, which has no Social Security in it | small planner error | memory of Form 540; PolicyEngine’s code |
| Colorado | From 2026, with federal income of $300,000 or more, deductions over $1,000 a person are added back | left out, in the notes, which give no size | [tax.colorado.gov](https://tax.colorado.gov/january-2026-tax-policy-updates), read |
| Hawaii | Long-term gains are taxed at 7.25% at most; the planner goes up to 11%. Also a second $1,144 exemption from 65 and the food credit under $60,000 (couple) | the ceiling and the credit are left out, in the notes; the second exemption is not in the notes | N-11 instructions and HRS 235-54 (excerpts). Official page: the ceiling works from $24,000 / $48,000 on the 2025 form, but by the statute's words from $48,000 / $96,000, as in PolicyEngine; still open, at most about $60 / $120 a year |
| Idaho | Medicare premiums are deductible. PolicyEngine charges everyone from 65 the premium; the planner knows the premium and does not deduct it | left out, not in the notes | 2025 instructions (revised March 2026), read |
| Illinois | No exemptions with federal income over $250,000 ($500,000 joint) | left out, in the notes | the planner’s notes; PolicyEngine’s code |
| Iowa | One person: no tax from 65 with $24,000 or less of income after the pension exclusion | left out, in the notes | PolicyEngine’s code |
| Kansas | A larger standard deduction from 65: $850 single, $700 for each spouse | left out, not in the notes | 2025 booklet (excerpt) |
| Maine | Too low. The deduction for pensions and withdrawals shrinks from $125,000 of federal income ($250,000 joint, both for 2025) and is gone $100,000 later; the standard deduction shrinks from $102,250 ($204,550) and is gone $75,000 ($150,000) later. The $6 to $7 in other households: exemption $5,300, in PolicyEngine $5,250 (official page: $5,300 is right). Not seen in this comparison, which has no conversions: the planner also deducts Roth conversions from 59 and a half (401(k) money from 55), and Maine does not allow it (official page) | left out, in the notes, which give no size | state pages and a tax firm (excerpts); widths of the first from PolicyEngine’s code |
| Massachusetts | Social Security and Medicare tax paid is deductible, up to $2,000 a person: $100 for each worker | left out, not in the notes | Form 1 line 11 (excerpt) |
| Minnesota | Both ways. Too low: the standard deduction shrinks from $244,400 of income. Too high: a credit for couples with two incomes, up to $526 here (the largest net gap is $242, because the first offsets part) | the first is left out, the second is not in the notes | 2026 M1 instructions and Schedule M1MA, read |
| Mississippi | PolicyEngine also exempts IRA withdrawals before 59 and a half. The state’s rule says early distributions do not qualify | PolicyEngine’s error | [35 Miss. Code R. 3-02-07-104](https://www.law.cornell.edu/regulations/mississippi/35-Miss-Code-R-SS-3-02-07-104), read |
| Missouri | Medicare premiums are deductible, but those taken from Social Security only at the taxed share of the benefits (at most 85%) | left out, not in the notes | Form 5695, read |
| Montana | PolicyEngine uses its own estimate of the 2026 deduction from 65 ($5,810; here $5,660) | difference of input | not checked |
| Nebraska | The extra deduction from 65 for a single person: $2,050, here $1,700 | small, in the notes | the planner’s notes |
| New Jersey | Three things, all too high. (1) From 62, with $3,000 or less from work, the unused part of the pension exclusion also covers interest, dividends and gains. (2) Between $100,000 and $150,000 the state excludes a share of the whole pension; the planner first cuts the pension to $75,000 or $100,000 and then takes the share. (3) Medicare premiums, as medical costs | (1) and (3) left out, not in the notes; (2) a planner error | (1) the exclusion and the age: state pages (excerpts); the $3,000: PolicyEngine’s code. (2) [the state’s table](https://www.nj.gov/treasury/taxation/njit7.shtml) (excerpt) |
| Ohio | Too low for couples where only one has a pension, pay or withdrawals: the joint credit (at most $650) needs $500 of such income from each, and the planner gives it anyway. Too high under $100,000: the $200 retirement credit (for one of the two over $100, a person of 38 with an early withdrawal, PolicyEngine is wrong: the credit is for income received on account of retirement). $7 a person from one exemption for all incomes | left out, in the notes; one gap is PolicyEngine’s | R.C. 5747.05(E) and 5747.055 (excerpts) |
| Oregon | One person of 46 with $53,000: PolicyEngine assumes a health insurance credit larger than the federal tax, so there is no federal tax to deduct | difference of input | PolicyEngine’s code and result |
| Rhode Island | Too low. The standard deduction and the exemptions shrink from $261,000 of income and are gone at $290,800 | left out, in the notes, which give no size | Advisory 2025-22, read |
| South Carolina | A credit for couples with two earners, up to $350 | left out, not in the notes | state pages (excerpts) |
| Utah | The income limit of the taxpayer credit is lower here than PolicyEngine’s ($18,213 against $18,696; official page: $18,696 is the 2026 amount), and a spouse from 65 gets the single person’s amount ($123, not $99) | small, the second in the notes as an approximation | the planner’s notes; PolicyEngine’s code |
| Vermont | No household agrees. Too high: $5,000 of long-term gains is free. Too low: the planner exempts $10,000 of any pension, but the state only certain government pensions ($660 to $760 by itself, partly hidden by the two others). And $10 to $191 too high: the planner has the amounts of 2025, and the state has published preliminary ones for 2026 | the gains rule is left out, not in the notes; the pension rule is wrong for a private pension (the notes say that the planner assumes a qualifying one) | IN-153 and the state’s page on retirement income (excerpts); 2026 amounts from PolicyEngine’s code, which cites the state’s IN-114 |
| Virginia | Couples who both have income get up to $259 back (the spouse tax adjustment). Also an $800 exemption from 65, worth $46. The split made this visible: before, PolicyEngine’s Partner B often had no income | the first is left out, not in the notes; the second is in the notes | [tax.virginia.gov](https://www.tax.virginia.gov/filing-status) (excerpt) |
| Washington DC | Three things. (1) Two couples, −$454 and −$564: PolicyEngine leaves out the federal deduction from 65, which DC allows from 2026. (2) One person with $362,000, −$1,388: who itemizes on the federal return must do so in DC and loses the standard deduction. (3) $20 to $55 for the other 21: the 2026 standard deduction is not settled (official pages: the tax office's booklet has $16,100 / $24,150 / $32,200, the newer Code $15,000 / $22,500 / $30,000, apparently without an increase for 2026); the planner has the Code's, PolicyEngine an estimate | (1) PolicyEngine’s error; (2) left out, not in the notes; (3) in the notes | (1) D.C. Code 47-1803.04, read earlier, and a tax news page (excerpt); (2) PolicyEngine’s code |
| West Virginia | One couple: the $8,000 from 65 cannot be more than the person’s own income | small; the planner gives the full $8,000 | PolicyEngine’s code only |
| Wisconsin | A credit for couples with two earners, up to $480; and Medicare premiums are deductible ($202 to $516); so are premiums for marketplace insurance, before 65 as well (official page) | left out, not in the notes | statute, older version, and 2025 Schedule SB (excerpts) |

## What to fix first

By size, by how many people it touches, and by direction (too little tax makes a plan look better than it is).

1. **Maine**, the two shrinking deductions. Too low, 11 of 24 households, up to $4,941 a year, starting at an ordinary $102,250 of income. Also the pension deduction
   for Roth conversions, which Maine does not allow (official page): about $3,570 too low in a year with $60,000 of wages and a $49,824 conversion.
2. **New Jersey**, the unused exclusion that also covers investment income, and the order of cap and share. Too high, 5 of 24, up to $1,513 here. Outside this
   set it can be more: for a couple of 66 living on $100,000 of long-term gains the planner charges $2,529, where the rule would leave nothing; a single
   person of 66 withdrawing $125,000 is charged about $1,190 too much.
3. **Vermont**, the pension exemption (an error, $660 to $760 too low by itself, $200 to $280 after what goes the other way), the free $5,000 of gains ($335 to $440 too high) and the 2026 amounts.
   Small, but no household is right.
4. **Virginia**, the spouse tax adjustment. Almost every couple, up to $259.
5. **Colorado and Rhode Island**, high incomes only ($300,000 and $261,000), too low by up to $1,474 and $1,971.
6. **Hawaii**, the ceiling on gains, up to about $890 too high for people who sell a lot.
7. **Medicare premiums in Idaho, Missouri, Wisconsin and New Jersey**, up to $518 too high from 65; the planner already knows the premium.
8. **Two-earner credits (Wisconsin, South Carolina, Minnesota) and work tax deductions (Alabama, Massachusetts)**: working years only, up to $835.

Even without a fix, the notes of the states marked "not in the notes" should say what is left out.

## People who itemize on the federal return

The review found this outside the 960. When state tax is high enough that itemizing beats the federal standard deduction, some states make you itemize there as well,
and the state standard deduction is lost. The planner never does that. For one person of 64 with wages only, planner minus PolicyEngine: Virginia at $300,000 −$503,
DC at $250,000 −$1,275, Oklahoma at $400,000 −$286, Georgia at $350,000 +$635, Missouri at $400,000 +$138. A mortgage or large gifts would bring
people there at lower incomes. So "matches" holds for people who take the standard deduction.

Official pages: Virginia, DC, Oklahoma and Georgia do make federal itemizers itemize. **Missouri does not** (only people whom the federal rules force to itemize):
there one takes the larger of the two, so the standard deduction is not lost, and the planner is too high because itemizing can be worth more.

## What this does not cover

- One outside program, one tax year, 24 households a state, no children, no mortgage or other itemized costs (one household itemized, because of its state tax), no pension for Partner B, and investments always half each.
- Two mistakes that both programs share do not show. "Matches" means "agrees with PolicyEngine", not "is right".
- The causes were found by comparing with PolicyEngine's own steps. PolicyEngine's own amounts are used for Arkansas (up to $295), Vermont (up to $191), Montana, Utah, DC and Maine.
- Oregon's correction is set by hand for its one household. The Medicare premium is taken as PolicyEngine's tax with and without it, so neither the premium nor a state's limits on it were tested. West Virginia, Iowa and California rest on one household each.
- Maine's personal exemption shrinks as well, from $341,000 ($409,150 joint) of state income in 2026; no household here reaches that.
- The excerpts above were opened on the official pages later the same day (`2026-12-28-state-tax-official-pages.md`), by an AI session. A person should still open the Maine, New Jersey and Vermont pages before those rules change. Sites that refused this session: nj.gov, maine.gov and the
  Maine legislature, tax.vermont.gov, tax.virginia.gov, revenue.wi.gov, files.hawaii.gov, ohio.gov, dfa.arkansas.gov, revenue.alabama.gov, dor.sc.gov, tax.wv.gov, ksrevenue.gov, code.dccouncil.gov.

## How to run it again

`outside-check/README.md`, row "Federal and state tax". `policyengine_check.py 0 one` and `1 one` give the old, unsplit run; `compare.py` reads them once renamed to `pe_0.json` and `pe_1.json` in a copy of the folder (654 / 767 / 893, equal to the
former fixture in every state answer); `nopremium` takes PolicyEngine's Medicare premium out; `state-causes.mjs` adds the causes.
