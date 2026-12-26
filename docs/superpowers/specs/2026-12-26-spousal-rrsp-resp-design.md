# Spousal RRSP and RESP (Canada): design and plan

Date: 2026-12-26. PR 5 of [canada-next-roadmap.md](../../canada-next-roadmap.md). Status: **written after the first build**, because the owner's request for a reviewed
spec arrived while the code was being written. It is reviewed before the merge, and a decision found wrong here changes the code.

## Spousal RRSP

**The need.** Pension splitting reaches RRSP money only from 65. A couple with one large RRSP who retires earlier evens out the two returns by paying into the other's plan.

**The rules** (CRA guide T4040 and canada.ca, read 2026-12-26):

- The contributor uses their own room and takes the deduction; the money is the spouse's.
- A withdrawal is the contributor's income up to what they paid into any spousal plan in that year and the two before. The rest is the spouse's.
- The RRIF minimum is always the spouse's. The rule does not apply in the year the contributor dies.
- Contributions stop after the year the spouse turns 71.

**Decisions.**

1. **A percentage of each partner's own contribution**, 0 by default. The employer's match stays with the employee.
2. **No separate spousal plan.** The spouse's RRSP draws count as spousal money first, never a LIF's. The contributor's tax is never too low, but a couple who could draw the spouse's own plan first would pay
   less in the first two or three years, and when the contributor has the lower income the household's tax can come out too low.
3. **The meltdown of a partner waits** while more than a tenth of it would be taxed back; a smaller part is taxed to the contributor and the meltdown goes on. (The first build stopped it for any contribution:
   1% a year, $270, switched off a meltdown of $110,000.)
4. **Attribution sits in `extraDrawA`**, which both the tax and the benefits read, so the two agree.
5. Left out: a contributor over 71 paying into a younger spouse's plan; the income line does not know that a draw will be taxed to the other partner.
6. **What was paid in during the two years before the plan** is one box per partner, read as last year's. Without it a couple who has just retired saw none of the rule.

## RESP

**The rules** (canada.ca, read 2026-12-26): a 20% grant; $500 of grant room for each calendar year from birth, $1,000 a year with catch-up, $7,200 in all, to the end of the year of 17;
at 16 and 17 only if at least $2,000 was paid in (or $100 in each of four years) before the end of the year of 15 (a balance entered counts, less its grants; its growth is not told apart); $50,000 of contributions per child for life (what was paid in before the plan is taken as five times the grants so far, so it can be missed when a large sum was paid in one year); the grant and growth are the
student's income, the contributions nobody's.

**Decisions.**

1. **Four boxes on each child's row**: balance, yearly contribution, grants so far, the age studies start. A child without them is stored as before.
2. **The balance is in no total.** It is the child's money. Counting it would make the plan look able to retire on it.
3. **Paid out evenly over four years of study** and set against the household's spending in those years. No tax: a student with the usual credits owes little or none.
4. **The contribution is spending** that is not repeated in retirement, so it sizes no reserve and is no guardrail withdrawal. The payments don't lower the draw that the guardrails and the first withdrawal record: they last four years.
5. **Growth follows the plan's stock return.** An RESP usually moves to bonds before the studies; the planner says it does not model that.
6. Left out, and said so: the additional grant for lower incomes (two CRA pages disagree on the income bands), the Canada Learning Bond, provincial grants, a child who does not study.

## What can be wrong, and how it is caught

| Risk | Check |
|---|---|
| A contribution is taxed to the wrong person | Three-year cases by hand; the sum of the two returns' income is unchanged |
| The grant is over a limit | By hand: late start, catch-up, the lifetime limit, 16 and 17 |
| Money counted twice | The household with an RESP against the same one without, with the difference followed by hand |
| Saved plans move | `canada.json` and `us.json` unchanged |

## Plan

1. `spousal.js` and `resp.js`. 2. The year loop, tax split and benefits. 3. Inputs, year table, chart, CSV, report. 4. Tests by hand. 5. Help, README, topic file. 6. Opus on the code, Fable on the engine part, full tests.
