---
title: How far can you trust the numbers?
summary: What is solid, what is an estimate, and what nobody has checked.
related: checks figure-sources not-checked not-modeled markets
---
**In short:** the yearly arithmetic and ordinary US federal tax are well checked. State tax is an estimate. Nobody has checked the Canadian planner against outside software. And no planner can know what markets, laws or your health will do.

## Who did the checking

The planner was written by an AI. AI sessions also did the checks. Some of them compared the planner with programs that other people wrote. Others were a second calculation made by the same kind of AI, which can share the first one's misunderstandings. **This is not an independent audit, and no tax professional has reviewed it.**

## What you can rely on more

- **Money adds up.** In about 348,000 years of random households, no dollar appeared or vanished.
- **Federal income tax.** With the amounts of 2026, in 1,224 ordinary households all came within $1 of two outside tax programs. In a harder set of 3,480, all but 14 came within $1 of at least one of them. The amounts of {{year}} were read from the official documents and the same rules use them, but the comparison was not run again for {{year}}. [Where each figure comes from](figure-sources).
- **Examples the government prints.** IRS documents and federal regulations show worked examples. We could use 54 of them, and 46 gave the printed answer. In three of the other eight, the IRS example doesn't follow its own rule. In three more, the form rounds a rate and the planner doesn't, a difference of $6 to $63. The last two are simplifications: one is in the list of small errors below, and the other is the [withdrawal table](f-withdrawals) for a spouse more than ten years younger. An example tests one rule, not your whole plan.
- **Simple whole plans.** For eleven households in Texas, two other planners ended close to this one, apart from differences whose cause is known. Plans with fixed Roth conversions, or run through real market years, ended close to one of them too, apart from one with very large conversions.
- **Harder whole plans.** Twelve plans combined things like Roth conversions, a death, Medicare surcharges, state tax and past markets. Eleven ended within 1.4% of one other planner, and one ran out of money at the same age. Most of the difference comes from rules the two programs treat differently. The bond reserve and money leaving through the year, which are the normal settings here, could not be compared.

## What is an estimate

- **State tax.** Against one outside program, 72% of 960 test households came within $5 a year, 85% within $100, and 96% within $500. How good it is depends on your state: in 13 states every test household agreed with that program (which doesn't prove both right), and in Rhode Island and Colorado the planner's tax can be more than a thousand dollars too low at high incomes. [Find your state](state-tax).
- **Later years.** The planner takes today's law and raises it with inflation. Congress and the states will change it.
- **Success rates.** They assume markets like those of the US record. In a test with two households, each point a year less from stocks took 5 to 10 points off the Monte Carlo rate. The [charts](charts) show the same test for your own plan. The return you enter isn't used in these rates. Any change draws new random paths, though, so the Monte Carlo rate can still move by a point or two.
- **Your inputs.** Spending and the investment return matter far more than any tax detail. Try a return one point lower and see.

## Small errors we know about

These are open. They were left because they are small or rare.

- **Selling from a very large brokerage account:** the taxed part of a sale is measured after the year's growth. In one test with $3.5 million, tax was $230 to $630 a year too high.
- **A brokerage account after a market fall:** when the account is worth less than you paid, the planner forgets what you paid and later taxes the recovery as a gain. This touches the past-market and Monte Carlo views, and the main plan only while a market scenario is on. In tests over all past starting years, most cost nothing. The worst was about $2,400 of extra tax over a whole plan for a couple with $500,000, and $79,000 for one with $3.5 million of newly invested money. If you buy marketplace insurance before 65, the error can instead make a bad market look much better than it should. The Canadian planner has the same rule.
- **North Carolina from 2030:** the planner leaves out later tax cuts that we could not read in the law itself. If they hold, its tax there is too high, by up to about $1,200 a year in our test plans.
- **Gains above $1.2 million in one year, with a mortgage:** two of 3,480 households came out $1,686 to $2,380 too high.
- **Health premiums:** the yearly cost after the credit can be about $20 higher than on the tax form, which rounds.
- **Social Security for people born before 1943:** if they claimed after full retirement age and you enter the amount at that age, the planner adds too much for waiting. In the official example it is $19.60 a month too much. Enter the amount actually paid instead.
- **Unusual child credit cases:** four of 3,480 households were off by up to $344. The two outside programs disagree with each other there too.

## How to check it yourself

1. Compare the first year with your last tax return. Similar income should give a similar tax.
2. Open the year-by-year table and pick one year. Add up income and withdrawals, then spending and tax. They should match.
3. Follow a [worked example](formulas) with a calculator.
4. Enter the same plan in another planner. If the answers differ a lot, look for the input that explains it.

If you find an error, please [report it](https://github.com/amacgrog/Fire-Planner/issues). Never post your real financial details there: that page is public.
