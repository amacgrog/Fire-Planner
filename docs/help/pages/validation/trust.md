---
title: How far can you trust the numbers?
summary: What is solid, what is an estimate, and what nobody has checked.
related: checks figure-sources not-checked not-modeled markets
---
**In short:** the yearly arithmetic and ordinary US federal tax are well checked. State tax is an estimate. The [Canadian planner](trust/canada) has been checked too, but less, and Quebec least of all. And no planner can know what markets, laws or your health will do.

## Who did the checking

The planner was written by an AI. AI sessions also did the checks. Some of them compared the planner with programs that other people wrote. Others were a second calculation made by the same kind of AI, which can share the first one's misunderstandings. **This is not an independent audit, and no tax professional has reviewed it.**

## What you can rely on more

This part and the next two are about the US planner.

- **Money adds up.** In about 348,000 years of random households, no dollar appeared or vanished.
- **Federal income tax.** With the amounts of 2026 and again with those of 2027, in 1,224 ordinary households all came within $1 of two outside tax programs. In a harder set of 3,480, all but 14 or 15 came within $1 of at least one of them. The amounts themselves were read from the official documents. [Where each figure comes from](figure-sources).
- **Examples the government prints.** IRS documents and federal regulations show worked examples. We could use 54 of them, and 46 gave the printed answer. In three of the other eight, the IRS example doesn't follow its own rule. In three more, the form rounds a rate and the planner doesn't, a difference of $6 to $63. The last two are simplifications: one is in the list of small errors below, and the other is the [withdrawal table](f-withdrawals) for a spouse more than ten years younger. An example tests one rule, not your whole plan.
- **Simple whole plans.** For eleven households in Texas, two other planners ended close to this one, apart from differences whose cause is known. Plans with fixed Roth conversions, or run through real market years, ended close to one of them too, apart from one with very large conversions.
- **Harder whole plans.** Twelve plans combined things like Roth conversions, a death, Medicare surcharges, state tax and past markets. Eleven ended within 2.4% of one other planner, and one ran out of money at the same age. Most of the difference comes from rules the two programs treat differently. The bond reserve and money leaving through the year, which are the normal settings here, could not be compared.

## What is an estimate

- **State tax.** Against one outside program, 77% of 960 test households came within $5 a year, 89% within $100, and 98% within $500. How good it is depends on your state: in 17 states every test household agreed with that program (which doesn't prove both right), and in others the planner's tax can be hundreds of dollars off for some people, in Washington DC over a thousand too low. [Find your state](state-tax).
- **Later years.** The planner takes today's law and raises it with inflation. Congress and the states will change it.
- **Medicaid from 2027, before 65.** Its work rule can be met with $580 of income a month. The planner checks the year's total, but states check by month. If you take the money out once a year and your state counts it only in that month, you could owe a whole premium the planner leaves out. Ask your state how it counts. [How it works](f-health-insurance)
- **Success rates.** They assume markets like those of the US record. In a test with two households, each point a year less from stocks took 5 to 10 points off the Monte Carlo rate. The [charts](charts) show the same test for your own plan. The return you enter isn't used in these rates. Any change draws new random paths, though, so the Monte Carlo rate can still move by a point or two.
- **Your inputs.** Spending and the investment return matter far more than any tax detail. Try a return one point lower and see.

## Small errors we know about

These are open. They were left because they are small or rare.

- **Selling from a very large brokerage account:** the taxed part of a sale is measured after the year's growth. In one test with $3.5 million, tax was $230 to $630 a year too high.
- **Selling at a loss:** when you sell from a brokerage account that is worth less than you paid, no gain is taxed. But the planner doesn't use the loss to lower your other tax, as a real return could.
- **North Carolina from 2035:** the law can cut the rate further, down to 2.49%, in years when the state takes in enough money. The planner stays at 2.99%.
- **Gains above $1.2 million in one year, with a mortgage:** two of 3,480 households came out $1,636 to $2,380 too high.
- **Health premiums:** the yearly cost after the credit can be about $30 higher than on the tax form, which rounds.
- **Social Security for people born before 1943:** if they claimed after full retirement age and you enter the amount at that age, the planner adds too much for waiting. In the official example it is $19.60 a month too much. Enter the amount actually paid instead.
- **Unusual child credit cases:** four of 3,480 households were off by up to $344. The two outside programs disagree with each other there too.

## The Canadian planner {#canada}

The planner was written by an AI, and AI sessions did the checks. **This is not an independent audit, and no tax professional has reviewed it.** [Who did the checking](trust)

- **Income tax.** Against one outside calculator, 849 of 960 test returns came within $5, for 2026 and 2027 together. At first 762 did; that comparison found errors in the planner, and 849 is the count after they were corrected. In five provinces every one did. Of the other 111, 55 are in Quebec, all but one of them within $100, and 40 are in British Columbia, where the calculator has a wrong amount.
- **Pensions and benefits.** The start ages of CPP, QPP and OAS, the RRIF minimum, the CPP survivor's pension and GIS match the governments' own tables.
- **Whole plans.** Twelve plans were compared with one other planner. As they stand, seven ended within 5%, two were 7% and 13% apart, and three ran out of money 3 to 5 years later here. The three last longer here mostly because of benefits the other planner leaves out. The 13% is the CPP survivor's pension, which it doesn't have, and part of the 7% is Quebec's drug insurance premium, which it doesn't charge. With the known differences in rules lined up, all twelve stayed within about 1% in every year.
- **Quebec.** How a survivor's pension combines with your own follows Quebec's Act, read in full, but no official example was found to test it with. The planner with the whole plans had no Quebec tax, so that part was written for the check.
- **The first RRIF payment.** The planner takes the first minimum in the plan year when you are 71. If your birthday has already passed when the plan starts, that is a year early. On an RRSP of $500,000 it is $26,400 taken and taxed a year too soon.
- **A very large gain in British Columbia or Newfoundland and Labrador.** The provincial part of the minimum tax uses last year's rates. On a gain of $900,000 the outside calculator was about $1,200 and $500 a year away.
- **Not compared:** tax with children, pension splitting or self-employment; and whole plans with working years, a home, bonds, children, changing markets, or money leaving through the year, which is the normal setting.

What the list above says about later years, success rates and your inputs is true for Canada too. [Every check](checks), and [how the planner differs](canada).

## How to check it yourself

1. Compare the first year with your last tax return. Similar income should give a similar tax.
2. Open the year-by-year table and pick one year. Add up income and withdrawals, then spending and tax. They should match.
3. Follow a [worked example](formulas) with a calculator.
4. Enter the same plan in another planner. If the answers differ a lot, look for the input that explains it.

If you find an error, please [report it](https://github.com/amacgrog/Fire-Planner/issues). Never post your real financial details there: that page is public.
