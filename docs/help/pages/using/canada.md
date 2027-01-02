---
title: The Canadian planner
summary: What works the same, what is different, and what these help pages don't cover yet.
related: start finding-your-way ca-rrsp-meltdown f-ca-tax trust
covers: cppClaimingCard cppClaimingFieldBtn cppClaimingApplyBtn fedRateChangeBtn
---
The Canadian planner is a separate file with the same page. The results, charts, scenarios, undo, market scenarios, loans, housing and spending all work as these pages describe. It opens blank too, and shows results once it has its answers.

::: note
**It has been checked, but less than the US planner.** On 849 of 960 test returns in all ten provinces, income tax came within $5 of one outside calculator. CPP, OAS, GIS and the RRIF minimum match the governments' own tables. Twelve whole plans were compared with one other planner. Quebec has been checked less than the other provinces. [How far you can trust it](trust/canada) has the details. The amounts of {{year}} were read from the official pages ([where each figure comes from](figure-sources)).
:::

## What is different

| In the US planner | In the Canadian planner |
|---|---|
| 401(k), traditional IRA | [RRSP](term:rrsp), which becomes a [RRIF](term:rrif) |
| Roth IRA | [TFSA](term:tfsa) |
| Social Security | [CPP](term:cpp) (or QPP) and [OAS](term:oas), each with its own start age |
| Filing jointly | Two separate returns, with [pension splitting](term:pension-splitting) |
| Roth conversions | Taking more from the RRSP early, called the meltdown |
| State tax | Provincial tax, for ten provinces |
| ACA credit, Medicare surcharges | None |
| Cliff plan | [[Stop RRSP draws at this income]], and a plan optimizer that sets it age by age |
| An inherited IRA | None |
| Self-employment tax | Both halves of CPP or QPP, on an income stream marked [[Self-employment]] |

## CPP and OAS amounts

A new plan asks for both. For OAS, **Full amount** in the guide fills in {{ca.oas.month}} a month, for someone with 40 years in Canada. If you will get less, type your own figure, or 0 for none. With a smaller OAS and a low income, [GIS](f-ca-benefits) makes up the missing part.

**No CPP statement at hand?** Press [[Use a rough estimate]] under the amount. The planner puts your pay through the real [CPP formula](f-ca-benefits/cpp-estimate) (the QPP's in Quebec), as if you had earned about today's pay from age 22 until you retire. Change [[Age you started working in Canada]] if you started later or moved here. If you used to earn more, open [[Did you earn more in the past?]] and type that pay and the age it ended. The planner never fills the estimate in by itself. Replace it when you have your statement.

**Add your pension, or say you have none.** While it is left out, GIS and the other benefits that depend on income may show too high. The line under the verdict says so, and so do the printed report and the CSV file.

Choose what your number is under [[Partner A CPP amount is]] and [[Partner A OAS amount is]]. If it is the amount you'd get at 65, the planner moves it to your start age: CPP pays 0.6% less for each month before 65 (in Quebec 0.5% to 0.6%, depending on the size of the pension) and 0.7% more for each month after, and OAS pays 0.6% more for each month after 65. If it is already the amount at your start age, the planner uses it as typed.

## When to start them

The **When to start CPP and OAS** card tries every CPP age from 60 to 70 (72 in Quebec) with every OAS age from 65 to 70, on your whole plan, and marks the best pair: the one where the money lasts longest, then the one that leaves the most after tax. A pair that leaves more is passed over if it draws on your home sooner, or if your guardrails would cut spending below today's plan. The card says so when that happens. Press [[Use these ages →]] to take it. For a couple whose CPP start ages are both still open, the first table tries every pair of CPP ages, Partner A's down and Partner B's across, with OAS at the best ages found. The tables under **Each partner's CPP and OAS** keep the other partner at the best ages found.

It can only compare an amount entered at 65. The answer leans on how long you plan to live: for a single person, the line under the table shows the best ages if the plan ends at 80, 85, 90 or 95. Starting later also protects you if you live longer than you planned, which this ranking does not count.

## If one of you dies first

Under [[Survivor]], the partner who is left gets their own CPP plus the CPP survivor's pension. It is worked out from the late partner's amount at 65, whatever age they started:

- **At 65 and over:** 60% of it.
- **Before 65:** a flat {{ca.cpp.flat}} a month plus 37.5% of it.

Once your own CPP has started, 40% of the smaller of that share and your own pension at 65 comes off, and the CPP has a maximum for the two together. With $1,000 a month each at 65, a survivor of 70 gets $1,000 + $600 − $240 = $1,360. In Quebec the QPP combines the two pensions its own way, and its flat amount depends on age and children: see [the survivor's pension](f-ca-benefits/survivor). OAS stops with the person who received it. A workplace pension stops too, unless you enter the share that goes on under [[Partner A's pension that goes on, %]] or [[Partner B's pension that goes on, %]].

**Already widowed?** Choose a single person and tick [[I'm widowed: add my late spouse's CPP]]. Enter their amount at 65 under [[Late spouse's CPP at 65 / month]]. The survivor's pension is then paid from the start of the plan, and the card above takes it into account when it compares start ages. From 60 to 64 you may also get the Allowance for the Survivor, if your income is low enough. Untick the box if you have remarried and no longer qualify for the Allowance; add the survivor's pension you still get as an income stream.

## Two what-ifs

Both are off at 0, and neither is a forecast.

- [[CPP and OAS cut, %]] takes that share off both pensions from a year you choose.
- [[Federal income tax rates change, %]] raises or lowers every federal rate from a year you choose. The button sets a rise of 20% from 2030.

## Your yearly RRSP saving

Under [[Partner A RRSP is set as]], choose [[Percent of pay]] and copy the percent from your payslip into [[Partner A RRSP, percent of pay]]. The planner caps it each year at the room your pay opens: 18% of it, up to the yearly maximum, less your employer's match. A line under the box shows the dollars and the most allowed. [[Share of the room]] at 100% always saves the maximum. A plan you saved earlier keeps its share until you switch.

To use room left over from earlier years, use the catch-up amount instead: a percent of pay never reaches into it.

## RRSP and TFSA room

Each partner has their own RRSP and TFSA balance. Money taken out is taxed on its owner's return, and the RRIF minimum follows its owner's age.

Type [[Partner A RRSP room]] and [[Partner A TFSA room]] if you know them: your notice of assessment shows the first and CRA My Account the second. Left at 0, the planner counts only the room that opens from this year on. That matters for the meltdown, which goes into the TFSA only while there is room; the rest pays for the year, and what is left goes to the non-registered account.

Once everyone has retired, money you don't spend, such as part of a RRIF minimum, goes into the TFSA too while there is room. While someone still works, the TFSA gets only what you set.

A catch-up amount is contributed on top of your usual contribution each working year, until the unused room runs out.

## Locked-in accounts (LIRA and LIF)

Money from a former employer's pension often sits in a [LIRA](term:lira): yours, but kept for retirement by law. Leave it out of the RRSP balance and enter it under [[Partner A locked-in balance]] or [[Partner B locked-in balance]].

- **Before it starts:** it grows like the RRSP and pays nothing. A plan can run short while money is still locked in. The verdict then says how much is locked and until when.
- **From [[Partner A LIF start age]]:** it becomes a [LIF](term:lif). The RRIF minimum comes out every year, needed or not. When your spending needs RRSP money, the LIF pays first, up to the year's maximum. Under federal law the maximum at 60 is about {{ca.lif.60}} of the balance and at 70 about {{ca.lif.70}}; from the year you turn 90 there is none.
- **Unlocking:** [[Partner A share unlocked once, %]] moves part of it to your RRSP in the first year the LIF pays, or later if your law sets a later age. A small balance is moved whole, even before the start age.

It is taxed like RRIF income. The planner splits the minimum with a spouse from 65, and everything a LIF pays from 71; the law lets you split all of it from 65. After a death it goes to the survivor. A LIF that was paying goes on; a LIRA follows the survivor's start age.

Locked-in money counts in your savings and in the share of the nest egg you have today, though you can't reach it yet.

**The pension law decides the limits.** [[Partner A pension law]] sets the yearly maximum, the share you can unlock and what counts as a small balance. [What each law allows](ca-locked-in/the-pension-law-matters).

## A spousal RRSP

Part of one partner's RRSP contributions can go into the other's account: set [[Partner A spousal RRSP share, %]] or [[Partner B spousal RRSP share, %]]. The contributor uses their own room and gets the deduction. Later the money is the other partner's income, which helps when one of you would otherwise have most of the RRSP money. Pension splitting does the same from 65, but not before.

One rule to watch: what your partner takes out in the year of a contribution, or the two years after it, is taxed to the contributor, up to the amount contributed. The RRIF minimum is not. The planner applies this to your partner's first RRSP draws, and holds their meltdown back while more than a tenth of it would be taxed that way. If you paid into a spousal plan in the two years before this one starts, enter it in [[Partner A spousal RRSP, last 2 years]] or [[Partner B spousal RRSP, last 2 years]].

## Education savings (RESP)

Add a child under [[Children]], then fill in what the RESP holds, what you put in each year and the grants received so far.

- The federal grant adds 20% of what you contribute: up to $500 a year, $1,000 when you are catching up a missed year, and $7,200 in all. $2,500 a year earns the full grant if you start by about age 3; later, up to $5,000 a year catches up. At 16 and 17 the grant is paid only if at least $2,000, or $100 in each of four years, went in before the end of the year the child turned 15.
- Contributions count as spending. They stop when the studies start, after the year the child turns 17, or at $50,000.
- The RESP is paid out over four years of studies, from 18 unless you type another age. The payments lower what your savings must pay. Add what the studies cost as an extra expense.
- The RESP is not in your savings or net worth.

Not counted: the extra grant for lower incomes, the Canada Learning Bond, Quebec's and British Columbia's own grants, and what happens if a child doesn't study (the grants go back, and the growth is taxed).

## Bonds

The [bond reserve](bond-reserve) works as it does in the US planner, with the RRSP and TFSA in place of the traditional and Roth accounts. A new plan starts with the same one: four years of expenses, [moved to stocks over five years](bond-glide) after you retire, spent first when stocks are 10% below their peak, and never more than 20% of your savings. [What that rests on](starting-bonds). Until V196 a new Canadian plan held five years of expenses for life; a plan you already have keeps its own settings.

- [[Expenses less CPP, OAS and pensions]] sizes the reserve on what your savings must pay. GIS and provincial benefits don't count.
- [[Bond reserve split]] sets how much sits in the RRSP and how much in the TFSA. Bonds in the RRSP leave the TFSA in stocks, whose growth is never taxed.
- There are no [bridge bonds](bridge-bonds): you can take money from an RRSP at any age without a penalty, only the tax.
- A plan that retires this year buys its reserve over its first years.

## Which account pays first

What these help pages call the brokerage account is the [[Non-registered account]] here. Spending in retirement comes from it first, then the RRSP, then the TFSA. Two settings under Strategy change that:

- [[Draw first]] can put the RRSP ahead of the non-registered account.
- [[Stop RRSP draws at this income]] keeps each partner's income under a line, such as the income where [OAS](term:oas) recovery starts. Other savings pay the rest. If they run out, the RRSP pays anyway, so your spending never goes short because of the line. RRIF minimums and gains can still take you past it.

The **Plan optimizer** card picks these for you, age by age, along with how much RRSP to melt down. Choose a goal, press [[Search →]], and read the list of ages before you press [[Apply this plan →]]. [[After-tax estate]] uses the returns your plan assumes. If you get OAS and a large RRSP is left, it can be [about $5,000 too high](f-ca-tax/estate). The two history goals test plans on past markets, and may change your bond reserve too. With [guardrails](guardrails) on, a plan that would spend less over your life than today's is offered only if it makes the money last longer or keeps you from drawing on your home as early, and the card says what you gain and what you give up. [[Search deeper]] takes longer and checks its plan against past markets before offering it.

An applied plan is used everywhere: the charts, the history view and your what-ifs. If you change your inputs, the card says so, and for an after-tax estate plan it also tells you whether your settings alone would now do better.

## A large gain

Selling a cottage or a business can owe the alternative minimum tax, a second calculation that counts the whole gain. The planner charges it when it is higher than the regular tax, and credits it back in the next seven years when there is regular tax to take it off.

## Strategies and formulas

Each has a page with a worked example: [the RRSP meltdown](ca-rrsp-meltdown), [pension splitting](ca-pension-splitting), [when to start CPP and OAS](ca-cpp-oas), [which account pays first](ca-draw-order) and [locked-in money](ca-locked-in). The arithmetic is under [income tax](f-ca-tax), [CPP, OAS and GIS](f-ca-benefits) and [RRSP, RRIF, LIF and RESP](f-ca-accounts).

## What isn't checked yet

::: notchecked id="canada-rules" who="either" what="Whole plans with working years, a home, bonds, children or changing markets have not been compared with another planner, and of the governments' own calculators only the CRA's for child and family benefits was tried, on two families."
:::

## Every input that only Canada has

These lists come from the planner itself.

::: canada-inputs /
