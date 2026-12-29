# Harder whole plans against Owl (2026-12-29)

Twelve plans that combine several complications, the US planner (V331) beside Owl 2026.11.19, year by year, 2026 amounts. By an AI session.
Plans: `outside-check/whole-plans/harder.json`. How to rerun: `outside-check/README.md`. RetireGolden was not used for these.

**Result.** As both programs stand, ten of the eleven plans that last end within 1.2% of Owl, seven of them within 0.4%; the eleventh ends 1.4%
higher. The twelfth runs out of money at the same age. With the known differences of rules lined up, all eleven are within 0.2%.
The comparison found **one error of the planner that was not known** (the cost basis after a market fall), sized **one known gap** (North
Carolina's later tax cuts) and explained the open 1.2% of the large brokerage plan in New York.

**After the fixes (V334, Canada V186).** Findings 1 and 2 are corrected. The figures below are those of V331; what moved:

| | V331 | V334 |
|---|---|---|
| ncConv, as is | -0.14 | +0.33 |
| ncDeath, as is | +0.12 | +0.57 |
| ncPension, as is | +1.42 | +2.33 |
| every other plan, and every plan lined up | | the same to 0.01 |

The three moved away from Owl because it stays at 3.99% in North Carolina and the law does not. Our tax there is $10,669, $17,694 and $14,573 lower over the
plan, at most $1,127 in a year, and the end balance 0.45% to 0.90% higher. "The cost basis" and "North Carolina" below describe the old engine;
`ALIGN=oldBasis` and `ALIGN=ncOld` bring each old rule back.

## The plans and the end balances

Ours less Owl's, percent of the end balance. "Lined up": a temporary copy of our engine takes Owl's rules (`ALIGN=all`, causes below); it is not how the
planner runs. "No dividends": the same with dividends left out of both.

| Plan | What it combines | Owl's end | As is | Lined up | No dividends |
|---|---|---|---|---|---|
| nyConv | NY couple, $130,000 converted a year, Medicare surcharges | $7,114,145 | -0.93 | -0.09 | -0.04 |
| ncConv | NC single, $110,000 converted a year, surcharges | $5,946,003 | -0.14 | -0.04 | -0.04 |
| paDeath | PA couple, large traditional accounts, a death at 78, surcharges for the survivor | $8,005,255 | +0.24 | +0.13 | -0.14 |
| ncDeath | the same in NC with $100,000 converted a year | $7,906,748 | +0.12 | -0.11 | -0.20 |
| txEarlyDeath | TX couple, $80,000 converted a year, a death at 68 | $7,530,484 | +0.25 | 0.00 | -0.08 |
| azEarly | AZ couple retired at 55 and 53, insurance credit, conversions | $11,625,747 | -0.02 | +0.19 | +0.08 |
| pa1929 | PA couple, markets from 1929, a death | $6,447,643 | +0.39 | +0.12 | -0.02 |
| ny1966 | NY couple, markets from 1966, conversions, the second partner dies | $22,807,796 | -0.22 | +0.19 | +0.10 |
| ncPension | NC couple, a pension with half to the survivor, a death | $3,304,695 | +1.42 | +0.03 | -0.05 |
| azMix | AZ single, a fund of 60% stocks and 40% bonds, conversions | $3,522,486 | -0.57 | -0.15 | -0.16 |
| nyAll | NY couple: early retired, insurance credit, 1966, conversions, pension, a death | $49,280,887 | -1.18 | +0.18 | +0.18 |
| paOut | PA couple, 1966, a death; runs out | lasts through A's age 86 | runs out at 87 | the same | the same |

In paOut both programs pay for everything through Partner A's age 86 and neither can at 87 (ages count on after A's death at 74): the same age. What is
left at 86 is $104,760 in Owl and 16% more here (1.3% less lined up). As it stands our plan misses the year at 87 by only $451, so a small change could move it a year.

First, five earlier plans were run again (single, couple, survivor, pension, trad) and later all eighteen: equal to the frozen Owl figures to the dollar. The one of them that runs out (`short`) does so at 79 in both programs; the register had called that a year apart.

## What Owl can hold

- **Fairly:** Medicare surcharges with the two-year lookback; a death with survivor benefits, a pension's survivor share, lower spending and single
  filing; fixed conversions per person; the insurance credit; past markets; the income tax of the five states used here (NY, PA, NC, AZ, TX).
- **A fixed mix of stocks and bonds, partly:** Owl rebalances to the mix every year. Our planner has no such setting: its bonds are a reserve
  with its own rules. azMix therefore puts all money in one balanced fund on our side, whose return and interest are those of the mix. That tests tax
  on bond interest, not our reserve. In real market years our side cannot represent the mix, so it was not forced.
- **Not at all:** our bond reserve, money leaving through the year (our default; Owl draws on 1 January), itemized deductions, the Medicaid work rule.
- Near the edge of running out its answer can be invalid: in paOut its loop stopped before the Medicare premium had settled (it charged $438 for a year that costs
  $2,435). `owl.py` now rejects any year below the basic premium.
- Its taxable Social Security was still $500 to $1,900 from settled, summed over a plan ($9,081 in paDeath); all else was at zero.

## Why the gaps are there

Each cause was tested by switching that rule alone (`ALIGN=<name>`), unless marked *read off*: from the yearly figures and arithmetic.

| Cause | Size | What it is |
|---|---|---|
| New York takes back the benefit of its lower brackets above $107,650; Owl leaves it out (`nyRecapture`) | nyConv -0.93 to +0.02, nyAll -1.18 to -0.33, ny1966 -0.22 to +0.02 | gap in Owl; the instructions of IT-201 have it and PolicyEngine agrees with us |
| Owl does not have New York's lower rates from 2027 (`nyRates`) | 0.05% to 0.2%, the other way | gap in Owl (N.Y. Tax Law 601, in our notes) |
| North Carolina 3.49% from 2027, Owl 3.99% (`nc`) | ncPension +1.42 to +0.39; ncConv -0.14 to -0.99 | gap in Owl |
| Arizona leaves a quarter of a gain untaxed and exempts $2,100 at 65; Owl does neither (`az`) | 0.2% | gap in Owl |
| Owl takes the federal extra deduction at 65 off Arizona income, we do not (*read off*) | azEarly: $110 to $160 a year at 70 to 73, $216 at 94 | settled on 2026-12-28: Arizona's law ([A.R.S. 43-1041](https://www.azleg.gov/ars/43/01041.htm), read in a browser) sets its own basic deduction, raised only by charitable gifts, with nothing for age 65: a gap in Owl, ours is right |
| Pennsylvania's tax forgiveness at low incomes; Owl has only the flat 3.07% (*read off*) | pa1929: $135 to $153 less tax at 67, 68 and 73 | gap in Owl |
| Owl's taxable Social Security not quite settled (*read off*) | txEarlyDeath $123 and $101 at 73 and 74, ncPension $110 at 72 | Owl's method |
| We file the year after a partner's last birthday in the plan jointly, as the year of the death; Owl has the death on 31 December and files that year single (`death`) | 0.4% to 0.9% of the end; $2,000 to $13,000 of tax in that one year, $35,600 in nyAll | both lawful, a question of when in the year; ours is the hopeful side |
| We convert in December, Owl on 1 January (`january`); an unspent required withdrawal is reinvested in December or January (`surplus`) | up to 0.8% | deliberate |
| The taxed share of a sale is measured after the year's growth (`gains`, finding 4) | up to 0.24% here; at the default timing up to $1,167 in a year ($2,086 in nyAll) and 0.31% | known simplification |
| Dividends on money that leaves or enters on 1 January: ours are on the opening balance (`DIV=0`) | $200 to $470 a year early; in the lined-up copy, which reinvests in January, later up to $4,000 less | simplification, small in ordinary years |
| The year an account runs empty: our sale includes the year's growth (*read off*) | once, in that year: tax $1,800 lower in nyConv at 66, $2,144 lower in ny1966 at 73, $375 higher in ncDeath at 72, $900 higher in paOut at 83 (no dividends) | simplification |
| The first year of Social Security: Owl pays eleven checks and leaves the twelfth untaxed (*read off*) | $100 to $1,400 in that year | Owl's rule |
| Whose traditional account pays first (*read off*) | equal in total, but the first required withdrawals differ: azEarly at 75, $11,000 less withdrawn and $1,500 less tax, ncDeath at 74 to 76, up to $2,400 less withdrawn and $390 to $660 less tax; in New York $640 to $760 more tax at 75 and 76, because each partner has an own $20,000 exclusion | either is possible |
| New York's $20,000 exclusion from 59½: Owl gives it in the year a person is 59, we from 60 (*read off*) | nyAll $343 at 59, $203 at 61 | the law depends on the birthday; ours is the careful side |
| The insurance credit's percentages: we keep the table of the plan's first year, Owl takes 2027's from 2027 (*read off*) | $100 to $600 a year in azEarly and nyAll | deliberate |
| Interest on the bond part of money withdrawn on 1 January (*read off*) | azMix, about $200 a year while the brokerage account pays | simplification |
| Surcharges are steps: incomes a few thousand dollars apart fall on two sides of a line | nyConv at 71, $4,231 more; paDeath at 86, $2,706 less (lined up) | follows from the causes above |
| At or under the Medicaid line we charge the full premium from 2027 (`medicaid`) | $26,900 once, in nyAll without dividends only | the work rule, read too strictly: corrected in V335 (`2026-12-29-rerun-2027.md`, finding 1) |

The larger yearly gaps of the lined-up copy (about $500 and up) were each traced to a cause above. The smaller ones were matched to causes by their pattern, and the split of
a year between two *read off* causes is a judgment. In azEarly and ny1966 the late years' gaps ($100 to $800 of tax in the no-dividend run) follow mostly from larger required withdrawals, which
follow from whose account paid first; that chain was not tested by a switch.

## Errors and gaps of the planner

**1. New, fixed in V334 / Canada V186: the cost basis falls with the market and never comes back (both planners).** When a brokerage account is worth less than what was paid for it,
the engine lowers the basis to the market value (`Math.min(bal.taxable, bal.taxableBasis ...)` in `balances.js`, and in `timing-loss.js`
and `run-projection.js`). When the market recovers, the recovery is taxed as a gain. By law the basis is the cost
([26 U.S.C. 1012](https://www.law.cornell.edu/uscode/text/26/1012)), and a fall in the price is not a loss until the sale
([26 CFR 1.165-4](https://www.law.cornell.edu/cfr/text/26/1.165-4)); both read on 2026-12-29. Owl keeps the cost.

- *Who:* past-market runs, Monte Carlo and market scenarios, for a brokerage account whose basis is near its value (new money) or after a crash as deep
  as 1929's. A projection with a steady return is not touched. The Canadian planner has the same lines; it was read, not run.
- *Size* (`outside-check/basis-loss.mjs`: every start year, default timing, in the first year's prices). Without marketplace insurance the tax is too high and the plan looks worse than it is:

| Household | Start years with over $100 too much tax | Worst total over the plan | Most in one year | End balance too low by up to |
|---|---|---|---|---|
| ordinary couple, $500,000 brokerage, basis 60% | 1 of 68 | $361 | $131 | $2,588 |
| the same, basis 100% | 8 of 68 | $673 | $444 | $4,785 |
| $3.5 million brokerage, basis 40%, Texas | 2 of 63 | $5,828 | $774 | $51,856 |
| the same, basis 100% | 31 of 63 | $37,935 | $5,020 | $347,948 |
| the same, California | 31 of 63 | $52,277 | $6,978 | $529,673 |
| the same, California, spending $224,000 | 28 of 63 | $78,822 | $24,639 | $1,171,319 |
| ordinary couple, basis 100%, New York | 20 of 68 | $1,173 | $996 | $20,886 |
| the same, spending $110,000 | 16 of 68 | $2,382 | $1,695 | $27,062 |

  The median start year loses nothing, and in none of these did the number of start years that last change.
- **With marketplace insurance before 65 it can flatter a plan, and by far more.** The gain it invents keeps the income above the Medicaid line; without it the
  planner charges the full premium in those years. A couple retired at 52 and 50 with $1.3 million in brokerage, in Texas: with a basis of 100% the end balance is
  over $10,000 too high in 19 of 56 start years (at most $2,620,841, from 1930) and too low in 8 (at most $112,729); with a basis of 60%, too high in 4 (at most
  $1,510,021) and too low in 1. All 56 start years last either way. A household that watched its income could convert a little to stay above the line, so the true loss is smaller.
- *The fix:* the basis stays when the value falls below it and is 0 only in an empty account; a sale at a loss takes its full share of the basis. One part differs from
  the trial patch behind the table above: money drawn during the year of an account under water. In an up year the growth it missed takes its share of the basis with it (without that, bonds at a steady
  return would build up a loss that never happened); in a down year it left before the whole fall, so fewer shares were sold and their basis stays. Measured again as the old rule against V334, the
  figures are therefore a little different from the trial's: worst total $83,450 (California, spending $224,000; end balance $1,198,386 too low), $38,633 and $53,257 for the two $3.5 million plans above it at basis 100%, $861 for
  the ordinary couple. With marketplace insurance: too high in 19 and 4 start years, at most $2,620,841 and $1,995,150. **These plans now look worse, as they should.** 3,000 random plans at a steady
  return (1,500 a country, over half with a start month) are equal to the old engine to the bit.
- *Canada, run for the first time* (six Ontario households, every start year, default timing, an unchanged copy of V185 against V186; not kept as a script): a couple with $500,000 at basis 100%: over $100 too much tax in 6 of
  64 start years, at most $1,272, end balance up to $82,603 too low; $3.5 million at basis 100%: 30 of 64, at most $76,315 and $991,060; a single person with $800,000 at basis 100%: 31 of 68, at most $30,884 and
  $266,758. No end balance was too high, and the number of start years that last did not change. The rule was confirmed in the CRA's guide T4037 ("Capital Gains - 2025", canada.ca, read 2026-12-28): the adjusted cost base is the
  cost, averaged over identical units, and a loss comes from a sale. The Act itself (sections 47, 53 and 54) was not read: its site asked for a check that the reader is a person.
- *Left as a simplification:* a loss from a sale is not used against other gains or income, in either country. The one exception: bonds of the reserve moved back to stocks at a loss take their basis along, which lowers a
  later gain there (at most $1,934 of tax over the $3.5 million plan).

**2. Fixed in V334: North Carolina's later cuts were left out.** The law was read on 2026-12-28 on ncleg.gov, both [S.L. 2026-41](https://www.ncleg.gov/EnactedLegislation/SessionLaws/HTML/2025-2026/SL2026-41.html),
section 44.1, and [G.S. 105-153.7](https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_105/GS_105-153.7.html) as it now stands: 3.49% for 2027 to 2029, 3.24% for 2030 to 2032, 2.99% after 2032, with no revenue condition. Only
further cuts of 0.25 points a year from 2035 to 2040, down to 2.49%, depend on the state's revenue; they are left out. What was written before: The table stops at 3.49% (2027). S.L. 2026-41 is reported to lower the rate to 3.24% for 2030 to
2032 and 2.99% from 2033. Tax is then up to $900 to $1,200 a year too high for these plans, $11,000 to $18,000 over a plan, and the end balance 0.4% to 0.9%
too low. The rates were seen only in search excerpts ([legislature's summary](https://www.ncleg.gov/Legislation/SummariesPublication/Summary/2026/11/S257-SMSV-136(sl)-v-4/),
[Sovos](https://sovos.com/regulatory-updates/trr/north-carolinas-2026-revenue-laws-scheduled-rate-reductions-gambling-winnings-withholding-sports-wagering-reporting-and-withholding-deposit-changes/)): a person should open the law first.

**3. Small: the year an account runs empty** (table above): one year's tax off by up to about $2,500, half of that at the default timing. Mostly too low.

## The large brokerage plan in New York

The 1.18% left open on 2026-12-28 has two parts. New York's take-back of the lower brackets, which Owl leaves out, is 0.7 points: without it 0.46% remains (0.52% with every
rule lined up). The rest is dividends on the money withdrawn on 1 January: with dividends left out of both programs, the lined-up plan is 0.06% apart in New York
and 0.03% in Texas. New York's rates from 2027 pull 0.2% the other way in the as-is figure.

## What still has no outside check

- The bond reserve and money leaving through the year, the planner's defaults: no program tried holds them.
- A fixed mix in real market years; itemized deductions, self-employment or inherited accounts inside a whole plan.
- How much to convert: the conversions were fixed in both.
- 2027 amounts. State rules in other states, at these incomes.

## What this does not show

One outside program, twelve made-up plans. Where both share a simplification, no gap shows. A cause found by a switch explains a gap; it does not prove our side right. In
the three plans with a large late balance, a percent hides many dollars: 0.18% of nyAll's end is $88,000 (nominal, 38 years on).

## Review

A second AI session, given the files and asked to prove the report wrong, recomputed the tables and traced the largest yearly gaps. It confirmed the end balances, the switches and
the cost-basis error, and corrected this report: the flattering case with marketplace insurance, the two parts of the New York gap, three causes that were missing (Arizona's extra
deduction, Pennsylvania's forgiveness, Owl's unsettled Social Security), one wrong cause (ncDeath at 74) and three sizes. It opened no law pages and did not rerun Owl.
