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
- **Federal income tax.** With the amounts of 2026 and again with those of 2027, in 1,224 ordinary households all came within $1 of two outside tax programs. In a harder set of 3,480, all but 14 or 15 came within $1 of at least one of them. The amounts themselves were read from the official documents. [Where each figure comes from](figure-sources).
- **Examples the government prints.** IRS documents and federal regulations show worked examples. We could use 54 of them, and 46 gave the printed answer. In three of the other eight, the IRS example doesn't follow its own rule. In three more, the form rounds a rate and the planner doesn't, a difference of $6 to $63. The last two are simplifications: one is in the list of errors below, and the other is the [withdrawal table](f-withdrawals) for a spouse more than ten years younger. An example tests one rule, not your whole plan.
- **Simple whole plans.** For eleven households in Texas, two other planners ended close to this one, apart from differences whose cause is known. Plans with fixed Roth conversions, or run through real market years, ended close to one of them too, apart from one with very large conversions.
- **Harder whole plans.** Twelve plans combined things like Roth conversions, a death, Medicare surcharges, state tax and past markets. Eleven ended within 2.4% of one other planner, and one ran out of money at the same age. Most of the difference comes from rules the two programs treat differently. The bond reserve and money leaving through the year, which are the normal settings here, could not be compared.

## What is an estimate

- **State tax.** Against one outside program, 72% of 960 test households came within $5 a year, 85% within $100, and 96% within $500. How good it is depends on your state: in 13 states every test household agreed with that program (which doesn't prove both right), and in Rhode Island and Colorado the planner's tax can be more than a thousand dollars too low at high incomes. [Find your state](state-tax).
- **Later years.** The planner takes today's law and raises it with inflation. Congress and the states will change it.
- **Success rates.** They assume markets like those of the US record. In a test with two households, each point a year less from stocks took 5 to 10 points off the Monte Carlo rate. The [charts](charts) show the same test for your own plan. The return you enter isn't used in these rates. Any change draws new random paths, though, so the Monte Carlo rate can still move by a point or two.
- **Your inputs.** Spending and the investment return matter far more than any tax detail. Try a return one point lower and see.

## Errors we know about

**One is large for some early retirees:**

- **Medicaid from 2027, before 65.** Medicaid now has a work rule. The planner assumes that a retired adult without a child of 13 or younger can't meet it, and charges the full premium. But a household income of $580 a month or more also meets the rule, and pensions, withdrawals from a traditional 401(k) or IRA, and investment income count. States check it by month, so when the income arrives can matter. So in years when your income is low enough for Medicaid, in a state that expanded it, the planner can charge you a whole premium you wouldn't owe. We found this on December 29, 2026, and it isn't corrected yet. [How it works](f-health-insurance)

The others are open too. They were left because they are small or rare.

- **Selling from a very large brokerage account:** the taxed part of a sale is measured after the year's growth. In one test with $3.5 million, tax was $230 to $630 a year too high.
- **Selling at a loss:** when you sell from a brokerage account that is worth less than you paid, no gain is taxed. But the planner doesn't use the loss to lower your other tax, as a real return could.
- **North Carolina from 2035:** the law can cut the rate further, down to 2.49%, in years when the state takes in enough money. The planner stays at 2.99%.
- **Gains above $1.2 million in one year, with a mortgage:** two of 3,480 households came out $1,636 to $2,380 too high.
- **Health premiums:** the yearly cost after the credit can be about $30 higher than on the tax form, which rounds.
- **Social Security for people born before 1943:** if they claimed after full retirement age and you enter the amount at that age, the planner adds too much for waiting. In the official example it is $19.60 a month too much. Enter the amount actually paid instead.
- **Unusual child credit cases:** four of 3,480 households were off by up to $344. The two outside programs disagree with each other there too.

## How to check it yourself

1. Compare the first year with your last tax return. Similar income should give a similar tax.
2. Open the year-by-year table and pick one year. Add up income and withdrawals, then spending and tax. They should match.
3. Follow a [worked example](formulas) with a calculator.
4. Enter the same plan in another planner. If the answers differ a lot, look for the input that explains it.

If you find an error, please [report it](https://github.com/amacgrog/Fire-Planner/issues). Never post your real financial details there: that page is public.
