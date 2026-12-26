---
title: The Canadian planner
summary: What works the same, what is different, and what this help doesn't cover yet.
related: start finding-your-way benefits trust
---
The Canadian planner is a separate file with the same page. The results, charts, scenarios, undo, market scenarios, loans, housing and spending all work as these pages describe.

::: note
**Its tax and benefit rules have not been through the checks described in this help.** Those checks cover the US planner only. Treat its answers with more caution.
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
| ACA credit, Medicare surcharges, claiming table | None |
| Cliff plan | [[Stop RRSP draws at this income]], and a plan optimizer that sets it age by age |
| An inherited IRA | None |
| Self-employment tax | Both halves of CPP or QPP, on an income stream marked [[Self-employment]] |

## CPP and OAS amounts

Choose what your number is under [[Partner A CPP amount is]] and [[Partner A OAS amount is]]. If it is the amount you'd get at 65, the planner moves it to your start age: CPP pays 0.6% less for each month before 65 and 0.7% more for each month after, and OAS pays 0.6% more for each month after 65. If it is already the amount at your start age, the planner uses it as typed.

## RRSP and TFSA room

Each partner has their own RRSP and TFSA balance. Money taken out is taxed on its owner's return, and the RRIF minimum follows its owner's age.

Type [[Partner A RRSP room]] and [[Partner A TFSA room]] if you know them: your notice of assessment shows the first and CRA My Account the second. Left at 0, the planner counts only the room that opens from this year on. That matters for the meltdown, which goes into the TFSA only while there is room; the rest goes to the non-registered account.

A catch-up amount is contributed on top of your usual contribution each working year, until the unused room runs out.

## Bonds

The [bond reserve](bond-reserve) works as it does in the US planner, with the RRSP and TFSA in place of the traditional and Roth accounts. A new Canadian plan starts plainer: five years of expenses, held for life, with no cap. To [move the bonds to stocks](bond-glide) after you retire, set [[Move the bonds to stocks over (years)]].

- [[Expenses less CPP, OAS and pensions]] sizes the reserve on what your savings must pay. GIS and provincial benefits don't count.
- [[Bond reserve split]] sets how much sits in the RRSP and how much in the TFSA. Bonds in the RRSP leave the TFSA in stocks, whose growth is never taxed.
- There are no [bridge bonds](bridge-bonds): you can take money from an RRSP at any age without a penalty, only the tax.
- A plan that retires this year buys its reserve over its first years.

## Which account pays first

Spending in retirement comes from the non-registered account, then the RRSP, then the TFSA. Two settings under Strategy change that:

- [[Draw first]] can put the RRSP ahead of the non-registered account.
- [[Stop RRSP draws at this income]] keeps each partner's income under a line, such as the income where [OAS](term:oas) recovery starts. Other savings pay the rest. If they run out, the RRSP pays anyway, so your spending never goes short because of the line. RRIF minimums and gains can still take you past it.

The **Plan optimizer** card picks these for you, age by age, along with how much RRSP to melt down. Choose a goal, press [[Search →]], and read the list of ages before you press [[Apply this plan →]]. [[After-tax estate]] uses the returns you entered. The two history goals test plans on past markets, and may change your bond reserve too. [[Search deeper]] takes longer and checks its plan against past markets before offering it.

An applied plan is used everywhere: the charts, the history view and your what-ifs. If you change your inputs, the card says so, and for an after-tax estate plan it also tells you whether your settings alone would now do better.

## A large gain

Selling a cottage or a business can owe the alternative minimum tax, a second calculation that counts the whole gain. The planner charges it when it is higher than the regular tax, and credits it back in the next seven years when there is regular tax to take it off.

## What isn't written yet

::: notchecked id="canada-rules" who="either" what="Canadian federal and provincial tax, CPP, OAS, GIS and the provincial benefits have not been checked against outside software or official examples."
:::

::: notchecked id="canada-strategies" who="session" what="The strategies of the Canadian planner (the RRSP meltdown, pension splitting, CPP and OAS start ages) have no pages with worked examples yet."
:::

::: notchecked id="canada-formulas" who="session" what="The Canadian formulas are not written out in this help yet. Until they are, the planner's own “Methodology & assumptions” card is the best description."
:::

## Every input that only Canada has

These lists come from the planner itself.

::: canada-inputs /
